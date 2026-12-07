/**
 * Septante v1 Clipboard & Vault (Section 7 & 33.5)
 * Scalable personal clip library with auto-titling, retention, pinning, secret detection,
 * version history, diff comparison, smart collections, storage quota & stack compilation.
 */
import { classifyTextObject } from './objects.mjs';
import { computeWordDiff } from './diff_undo.mjs';

const RETENTION_MS = {
  '1h': 3600 * 1000,
  '24h': 24 * 3600 * 1000,
  '7d': 7 * 24 * 3600 * 1000,
  '30d': 30 * 24 * 3600 * 1000,
  '90d': 90 * 24 * 3600 * 1000,
  '1y': 365 * 24 * 3600 * 1000,
  never: null,
};

const SECRET_PATTERNS = [
  /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /\bghp_[A-Za-z0-9]{20,}\b/,
  /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/,
  /\b(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2})[- ]?\d{4}[- ]?\d{4}[- ]?\d{3,4}\b/,
  /\bpassword\s*[:=]\s*\S+/i,
];

export function detectSensitiveSecret(text) {
  const s = text ?? '';
  return SECRET_PATTERNS.some((re) => re.test(s));
}

export function generateAutoTitle(content, clipType = 'text') {
  const trimmed = (content ?? '').trim();
  if (!trimmed) return 'Empty clip';
  if (clipType === 'url') {
    try {
      const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      return `Link: ${u.hostname}`;
    } catch { /* fallback */ }
  }
  const firstLine = trimmed.split(/\r?\n/)[0].trim();
  return firstLine.length > 48 ? `${firstLine.slice(0, 48)}…` : firstLine;
}

function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export class ClipboardVault {
  constructor({ defaultRetention = '30d', maxBytes = 50 * 1024 * 1024 } = {}) {
    this.clips = [];
    this.defaultRetention = defaultRetention;
    this.maxBytes = maxBytes;
  }

  saveClip({
    content,
    title = null,
    retentionPolicy = null,
    isPinned = false,
    collection = 'General',
    tags = [],
    sourceCaptureMethod = 'manual',
    allowSensitive = false,
    nowMs = Date.now(),
  }) {
    const text = content ?? '';
    const isSensitive = detectSensitiveSecret(text);
    if (isSensitive && !allowSensitive && sourceCaptureMethod !== 'manual') {
      return { saved: false, blockedReason: 'sensitive_secret_detected' };
    }

    const obj = classifyTextObject(text);
    const effectiveRetention = retentionPolicy || this.defaultRetention;
    const ttl = isPinned ? null : RETENTION_MS[effectiveRetention] ?? null;
    const expiresAt = ttl ? new Date(nowMs + ttl).toISOString() : null;

    const clip = {
      clip_id: `clip_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      title: title || generateAutoTitle(text, obj.type),
      title_method: title ? 'user_edited' : 'auto_heuristic',
      content: text,
      mime_type: 'text/plain',
      clip_type: obj.type,
      created_at: new Date(nowMs).toISOString(),
      last_used_at: new Date(nowMs).toISOString(),
      expires_at: expiresAt,
      retention_policy: effectiveRetention,
      is_pinned: isPinned,
      is_favorite: false,
      is_sensitive: isSensitive,
      is_trashed: false,
      collection,
      tags: [...new Set(tags)],
      source_capture_method: sourceCaptureMethod,
      fingerprint: isSensitive ? null : simpleHash(text.trim()),
      size_bytes: new TextEncoder().encode(text).length,
      versions: [],
    };
    this.clips.unshift(clip);
    return { saved: true, clip };
  }

  /**
   * Saves edited/transformed text as a new version without silently destroying original (Section 7.7).
   */
  editClipVersion(clipId, newContent, note = 'Edited') {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (!clip) return null;
    clip.versions.push({
      content: clip.content,
      saved_at: new Date().toISOString(),
      note,
    });
    clip.content = newContent;
    clip.size_bytes = new TextEncoder().encode(newContent).length;
    clip.last_used_at = new Date().toISOString();
    return clip;
  }

  compareClips(clipIdA, clipIdB) {
    const a = this.clips.find((c) => c.clip_id === clipIdA);
    const b = this.clips.find((c) => c.clip_id === clipIdB);
    if (!a || !b) return null;
    return computeWordDiff(a.content, b.content);
  }

  setCustomExpiry(clipId, expiresAtIso) {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (!clip || clip.is_pinned) return null;
    clip.expires_at = expiresAtIso;
    return clip;
  }

  renameClip(clipId, newTitle) {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (!clip || !newTitle.trim()) return null;
    clip.title = newTitle.trim();
    clip.title_method = 'user_edited';
    return clip;
  }

  togglePin(clipId) {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (!clip) return null;
    clip.is_pinned = !clip.is_pinned;
    if (clip.is_pinned) {
      clip.expires_at = null;
    } else {
      const ttl = RETENTION_MS[clip.retention_policy];
      clip.expires_at = ttl ? new Date(Date.now() + ttl).toISOString() : null;
    }
    return clip;
  }

  toggleFavorite(clipId) {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (clip) clip.is_favorite = !clip.is_favorite;
    return clip;
  }

  purgeExpired(nowMs = Date.now()) {
    let movedToTrash = 0;
    for (const clip of this.clips) {
      if (clip.is_pinned || clip.is_trashed || !clip.expires_at) continue;
      if (Date.parse(clip.expires_at) <= nowMs) {
        clip.is_trashed = true;
        movedToTrash++;
      }
    }
    return movedToTrash;
  }

  trashClip(clipId) {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (clip) clip.is_trashed = true;
    return clip;
  }

  restoreClip(clipId) {
    const clip = this.clips.find((c) => c.clip_id === clipId);
    if (clip) clip.is_trashed = false;
    return clip;
  }

  deleteForever(clipId) {
    this.clips = this.clips.filter((c) => c.clip_id !== clipId);
  }

  clearAll() {
    this.clips = [];
  }

  getStorageUsage() {
    const usedBytes = this.clips.reduce((s, c) => s + (c.size_bytes || 0), 0);
    const percent = Number(((usedBytes / this.maxBytes) * 100).toFixed(2));
    return { usedBytes, maxBytes: this.maxBytes, percent, warning: percent > 85 };
  }

  getSmartCollections() {
    const active = this.clips.filter((c) => !c.is_trashed);
    return {
      all: active.length,
      pinned: active.filter((c) => c.is_pinned).length,
      favorites: active.filter((c) => c.is_favorite).length,
      sensitive: active.filter((c) => c.is_sensitive).length,
      links: active.filter((c) => c.clip_type === 'url').length,
      code: active.filter((c) => c.clip_type === 'code').length,
      trash: this.clips.filter((c) => c.is_trashed).length,
    };
  }

  search(query = '', { collection = null, includeTrashed = false, onlyTrashed = false, smartFilter = null } = {}) {
    const q = query.trim().toLowerCase();
    return this.clips.filter((c) => {
      if (onlyTrashed) { if (!c.is_trashed) return false; }
      else if (!includeTrashed && c.is_trashed) return false;
      if (collection && c.collection !== collection) return false;
      if (smartFilter === 'pinned' && !c.is_pinned) return false;
      if (smartFilter === 'favorites' && !c.is_favorite) return false;
      if (smartFilter === 'links' && c.clip_type !== 'url') return false;
      if (smartFilter === 'code' && c.clip_type !== 'code') return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.content.toLowerCase().includes(q) ||
        c.collection.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }

  findDuplicates(clipId) {
    const target = this.clips.find((c) => c.clip_id === clipId);
    if (!target || !target.fingerprint) return [];
    return this.clips.filter((c) => c.clip_id !== clipId && !c.is_trashed && c.fingerprint === target.fingerprint);
  }

  compileStack(clipIds, stackTitle = 'Compiled Research Stack') {
    const selected = this.clips.filter((c) => clipIds.includes(c.clip_id) && !c.is_trashed);
    const seen = new Set();
    const unique = [];
    for (const c of selected) {
      const key = c.fingerprint || c.clip_id;
      if (!seen.has(key)) { seen.add(key); unique.push(c); }
    }
    return {
      title: stackTitle,
      totalSelected: selected.length,
      deduplicatedCount: unique.length,
      items: unique.map((c) => ({
        clip_id: c.clip_id, title: c.title, content: c.content,
        created_at: c.created_at, tags: c.tags, collection: c.collection,
      })),
    };
  }
}
