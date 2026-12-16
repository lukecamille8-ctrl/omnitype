const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const ENVELOPE_FORMAT = 'omnitype.e2ee.snapshot';
const ENVELOPE_VERSION = 1;
const ALGORITHM = 'AES-256-GCM+HKDF-SHA-256';
const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;
const RECOVERY_BACKUP_FORMAT = 'omnitype.recovery-backup';
const RECOVERY_BACKUP_VERSION = 1;
const RECOVERY_BACKUP_ALGORITHM = 'AES-256-GCM+PBKDF2-SHA-256';
const RECOVERY_BACKUP_ITERATIONS = 310000;

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  if (typeof value !== 'string' || value.length > 5_600_000 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError('Invalid base64url data.');
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function cryptoApi(cryptoImpl) {
  const api = cryptoImpl || globalThis.crypto;
  if (!api?.subtle || !api?.getRandomValues) throw new Error('Web Crypto is required for encrypted sync.');
  return api;
}

function assertKey(recoveryKey) {
  const bytes = base64UrlToBytes(recoveryKey);
  if (bytes.byteLength !== 32) throw new TypeError('The recovery key must contain 256 bits.');
  return bytes;
}

async function deriveAesKey(keyBytes, salt, accountId, crypto) {
  const material = await crypto.subtle.importKey('raw', keyBytes, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: encoder.encode(`omnitype.sync.v1:${accountId}`) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function derivePassphraseKey(passphrase, salt, crypto) {
  if (typeof passphrase !== 'string' || passphrase.length < 12 || passphrase.length > 512) {
    throw new TypeError('Recovery backup passphrases must be 12–512 characters long.');
  }
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: RECOVERY_BACKUP_ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Generate this once, show it to the user, and keep it off the sync server. */
export function generateRecoveryKey(cryptoImpl) {
  const crypto = cryptoApi(cryptoImpl);
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/**
 * Encrypt a recovery key into a portable backup controlled by the user.
 * The passphrase and recovery key never leave this process; the resulting
 * JSON contains only salt, IV and authenticated ciphertext.
 */
export async function createRecoveryBackup(recoveryKey, passphrase, cryptoImpl) {
  const crypto = cryptoApi(cryptoImpl);
  const keyBytes = assertKey(recoveryKey);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derivePassphraseKey(passphrase, salt, crypto);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`${RECOVERY_BACKUP_FORMAT}:${RECOVERY_BACKUP_VERSION}`), tagLength: 128 }, key, encoder.encode(bytesToBase64Url(keyBytes)));
  return {
    format: RECOVERY_BACKUP_FORMAT,
    version: RECOVERY_BACKUP_VERSION,
    algorithm: RECOVERY_BACKUP_ALGORITHM,
    kdfIterations: RECOVERY_BACKUP_ITERATIONS,
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ciphertext: bytesToBase64Url(new Uint8Array(ciphertext)),
  };
}

/** Restore a recovery key from a user-held encrypted backup. */
export async function restoreRecoveryKeyFromBackup(backup, passphrase, cryptoImpl) {
  if (!backup || backup.format !== RECOVERY_BACKUP_FORMAT || backup.version !== RECOVERY_BACKUP_VERSION || backup.algorithm !== RECOVERY_BACKUP_ALGORITHM || backup.kdfIterations !== RECOVERY_BACKUP_ITERATIONS) {
    throw new TypeError('Unsupported recovery backup.');
  }
  const crypto = cryptoApi(cryptoImpl);
  const salt = base64UrlToBytes(backup.salt);
  const iv = base64UrlToBytes(backup.iv);
  const ciphertext = base64UrlToBytes(backup.ciphertext);
  if (salt.byteLength !== 16 || iv.byteLength !== 12 || ciphertext.byteLength < 32 || ciphertext.byteLength > 128) throw new RangeError('Recovery backup parameters are invalid.');
  const key = await derivePassphraseKey(passphrase, salt, crypto);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`${RECOVERY_BACKUP_FORMAT}:${RECOVERY_BACKUP_VERSION}`), tagLength: 128 }, key, ciphertext);
    const recoveryKey = decoder.decode(plain);
    assertKey(recoveryKey);
    return recoveryKey;
  } catch {
    throw new Error('Unable to restore the recovery key. Check the backup and passphrase.');
  }
}

/** Encrypt a complete user-authorized snapshot. No plaintext field enters the envelope. */
export async function encryptSyncSnapshot(snapshot, recoveryKey, accountId, cryptoImpl) {
  if (!accountId || typeof accountId !== 'string' || accountId.length > 256) throw new TypeError('A valid account identifier is required.');
  const crypto = cryptoApi(cryptoImpl);
  const serialized = JSON.stringify(snapshot);
  if (typeof serialized !== 'string') throw new TypeError('Sync snapshot must be JSON-serializable.');
  const plaintext = encoder.encode(serialized);
  if (plaintext.byteLength > MAX_SNAPSHOT_BYTES) throw new RangeError('Sync snapshots are limited to 4 MiB.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(assertKey(recoveryKey), salt, accountId, crypto);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`${ENVELOPE_FORMAT}:${ENVELOPE_VERSION}:${accountId}`), tagLength: 128 }, key, plaintext);
  return {
    format: ENVELOPE_FORMAT,
    version: ENVELOPE_VERSION,
    algorithm: ALGORITHM,
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ciphertext: bytesToBase64Url(new Uint8Array(ciphertext)),
  };
}

/** Decrypt only on a client holding the user's recovery key. */
export async function decryptSyncSnapshot(envelope, recoveryKey, accountId, cryptoImpl) {
  if (!envelope || envelope.format !== ENVELOPE_FORMAT || envelope.version !== ENVELOPE_VERSION || envelope.algorithm !== ALGORITHM) {
    throw new TypeError('Unsupported encrypted sync envelope.');
  }
  if (!accountId || typeof accountId !== 'string' || accountId.length > 256) throw new TypeError('A valid account identifier is required.');
  const crypto = cryptoApi(cryptoImpl);
  const salt = base64UrlToBytes(envelope.salt);
  const iv = base64UrlToBytes(envelope.iv);
  const ciphertext = base64UrlToBytes(envelope.ciphertext);
  if (salt.byteLength !== 16 || iv.byteLength !== 12 || ciphertext.byteLength > MAX_SNAPSHOT_BYTES + 32) throw new RangeError('Encrypted snapshot size or parameters are invalid.');
  const key = await deriveAesKey(assertKey(recoveryKey), salt, accountId, crypto);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`${ENVELOPE_FORMAT}:${ENVELOPE_VERSION}:${accountId}`), tagLength: 128 }, key, ciphertext);
    return JSON.parse(decoder.decode(plain));
  } catch {
    throw new Error('Unable to decrypt this snapshot. Check the recovery key and account.');
  }
}

function recordTime(record) {
  const value = record?.updated_at || record?.last_used_at || record?.created_at || record?.createdAt;
  const time = value ? Date.parse(value) : 0;
  return Number.isFinite(time) ? time : 0;
}

function mergeRecords(localRecords, remoteRecords, idKey, conflicts) {
  const merged = new Map();
  for (const record of remoteRecords || []) {
    if (record && record[idKey]) merged.set(record[idKey], record);
  }
  for (const record of localRecords || []) {
    if (!record || !record[idKey]) continue;
    const remote = merged.get(record[idKey]);
    if (!remote) {
      merged.set(record[idKey], record);
      continue;
    }
    const localTime = recordTime(record);
    const remoteTime = recordTime(remote);
    if (JSON.stringify(record) !== JSON.stringify(remote) && localTime === remoteTime) {
      conflicts.push({ id: record[idKey], type: idKey, resolution: 'local', reason: 'same timestamp; local copy kept' });
    }
    if (localTime >= remoteTime) merged.set(record[idKey], record);
  }
  return [...merged.values()].sort((a, b) => recordTime(b) - recordTime(a));
}

/**
 * Deterministically combine two decrypted user snapshots after a stale-write conflict.
 * Local preferences and a non-empty local draft win; record collections union by ID.
 * Same-timestamp record conflicts are reported and keep the local record for explicit review.
 */
export function mergeSyncSnapshots(localSnapshot, remoteSnapshot) {
  if (localSnapshot?.format !== 'omnitype.user-snapshot' || remoteSnapshot?.format !== 'omnitype.user-snapshot' || localSnapshot.version !== 1 || remoteSnapshot.version !== 1) {
    throw new TypeError('Only OmniType user snapshots version 1 can be merged.');
  }
  const conflicts = [];
  const merged = {
    ...remoteSnapshot,
    ...localSnapshot,
    createdAt: new Date().toISOString(),
    hostDraft: localSnapshot.hostDraft?.trim() ? localSnapshot.hostDraft : remoteSnapshot.hostDraft || '',
    clips: mergeRecords(localSnapshot.clips, remoteSnapshot.clips, 'clip_id', conflicts),
    discussions: mergeRecords(localSnapshot.discussions, remoteSnapshot.discussions, 'discussion_id', conflicts),
    notes: mergeRecords(localSnapshot.notes, remoteSnapshot.notes, 'note_id', conflicts),
    flashcards: mergeRecords(localSnapshot.flashcards, remoteSnapshot.flashcards, 'card_id', conflicts),
    tasks: mergeRecords(localSnapshot.tasks, remoteSnapshot.tasks, 'task_id', conflicts),
    customSkills: mergeRecords(localSnapshot.customSkills, remoteSnapshot.customSkills, 'id', conflicts),
    activeDiscussionIndex: Math.min(Math.max(0, localSnapshot.activeDiscussionIndex || 0), Math.max(0, (localSnapshot.discussions || []).length - 1)),
    merge: { source: 'local+remote', conflicts, mergedAt: new Date().toISOString() },
  };
  return { snapshot: merged, conflicts };
}

function syncUrl(endpoint) {
  const url = new URL('/v1/snapshot', endpoint);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) throw new TypeError('Encrypted sync requires HTTPS (HTTP is allowed only on loopback).');
  return url;
}

/** Upload ciphertext with optimistic concurrency; the server never receives the recovery key. */
export async function uploadEncryptedSnapshot({ endpoint, token, envelope, etag = null, fetchImpl = globalThis.fetch }) {
  if (!token) throw new TypeError('A sync access token is required.');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  headers[etag ? 'If-Match' : 'If-None-Match'] = etag || '*';
  const response = await fetchImpl(syncUrl(endpoint), { method: 'PUT', headers, body: JSON.stringify(envelope) });
  if (response.status === 412) return { status: 'conflict', etag: response.headers.get('ETag') };
  if (!response.ok) throw new Error(`Encrypted sync upload failed (${response.status}).`);
  return { status: 'uploaded', etag: response.headers.get('ETag') };
}

/** Download only the opaque envelope. Decryption remains a separate client-only step. */
export async function downloadEncryptedSnapshot({ endpoint, token, fetchImpl = globalThis.fetch }) {
  if (!token) throw new TypeError('A sync access token is required.');
  const response = await fetchImpl(syncUrl(endpoint), { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return { status: 'empty', envelope: null, etag: null };
  if (!response.ok) throw new Error(`Encrypted sync download failed (${response.status}).`);
  return { status: 'downloaded', envelope: await response.json(), etag: response.headers.get('ETag') };
}

export async function deleteEncryptedSnapshot({ endpoint, token, etag, fetchImpl = globalThis.fetch }) {
  if (!token || !etag) throw new TypeError('An explicit sync token and current ETag are required to delete a snapshot.');
  const response = await fetchImpl(syncUrl(endpoint), { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, 'If-Match': etag } });
  if (response.status === 412) return { status: 'conflict' };
  if (response.status === 404) return { status: 'empty' };
  if (!response.ok) throw new Error(`Encrypted sync deletion failed (${response.status}).`);
  return { status: 'deleted' };
}
