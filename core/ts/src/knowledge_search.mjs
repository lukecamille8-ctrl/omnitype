/** Search user-owned local knowledge records without network access. */

function normalize(value) {
  return String(value ?? '').toLowerCase();
}

function snippet(value, query) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const at = query ? normalize(text).indexOf(normalize(query).split(/\s+/)[0]) : -1;
  const start = at > 60 ? at - 60 : 0;
  return `${start ? '…' : ''}${text.slice(start, start + 220)}${start + 220 < text.length ? '…' : ''}`;
}

function matchRecord(record, query) {
  const haystack = normalize([
    record.title, record.body, record.content, record.action, record.owner, record.due_date,
    record.source, record.provenance, ...(record.tags || []), ...(record.keywords || []),
  ].join(' '));
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean).every((term) => haystack.includes(term));
}

function addRecords(out, records, kind, fields) {
  for (const record of records || []) {
    if (!record || !fields.id(record)) continue;
    const title = fields.title(record);
    const body = fields.body(record);
    out.push({
      kind,
      id: fields.id(record),
      title,
      content: body,
      snippet: snippet(body || title, fields.query),
      provenance: fields.provenance || kind,
      privacy_label: 'offline_local',
      updated_at: record.updated_at || record.created_at || null,
      record,
    });
  }
}

/**
 * Search clips, notes, discussions, tasks, snippets and Skills together.
 * No OCR/transcript field is treated specially; callers may provide those
 * fields and they participate as ordinary local searchable text.
 */
export function searchKnowledge({ query = '', clips = [], notes = [], discussions = [], tasks = [], snippets = [], customSkills = [] } = {}) {
  const out = [];
  const base = (kind, id, title, body, provenance) => ({ id, title, body, provenance, query });
  for (const c of clips) { const f = base('clip', c.clip_id, c.title, c.content, c.source_capture_method || 'clip'); if (matchRecord({ ...c, ...f }, query)) out.push({ kind: 'clip', id: c.clip_id, title: c.title, content: c.content, snippet: snippet(c.content, query), provenance: f.provenance, privacy_label: c.is_sensitive ? 'sensitive_local' : 'offline_local', updated_at: c.last_used_at || c.created_at, record: c }); }
  for (const n of notes) { const f = base('note', n.note_id, n.title, n.body, 'note'); if (matchRecord({ ...n, ...f }, query)) out.push({ kind: 'note', id: n.note_id, title: n.title, content: n.body, snippet: snippet(n.body, query), provenance: 'note', privacy_label: 'offline_local', updated_at: n.updated_at || n.created_at, record: n }); }
  for (const d of discussions) { const body = (d.messages || []).map((m) => m.content).join('\n'); const f = base('discussion', d.discussion_id, d.title, `${d.draft_input || ''}\n${body}`, 'discussion'); if (matchRecord({ ...d, ...f, content: f.body }, query)) out.push({ kind: 'discussion', id: d.discussion_id, title: d.title, content: f.body.trim(), snippet: snippet(f.body, query), provenance: 'discussion', privacy_label: d.privacy_mode === 'private' ? 'private_local' : 'offline_local', updated_at: d.updated_at, record: d }); }
  for (const t of tasks) { const f = base('task', t.task_id, t.action, `${t.action} ${t.owner || ''} ${t.due_date || ''}`, t.source || 'task'); if (matchRecord({ ...t, ...f }, query)) out.push({ kind: 'task', id: t.task_id, title: t.action, content: f.body.trim(), snippet: snippet(f.body, query), provenance: f.provenance, privacy_label: 'offline_local', updated_at: t.updated_at || t.created_at, record: t }); }
  for (const s of snippets) { const f = base('snippet', s.shortcut, s.title, s.template, 'snippet'); if (matchRecord({ ...s, ...f }, query)) out.push({ kind: 'snippet', id: s.shortcut, title: s.title, content: s.template, snippet: snippet(s.template, query), provenance: 'snippet', privacy_label: 'offline_local', updated_at: null, record: s }); }
  for (const skill of customSkills) { const f = base('skill', skill.id, skill.name, skill.description, 'skill'); if (matchRecord({ ...skill, ...f }, query)) out.push({ kind: 'skill', id: skill.id, title: skill.name, content: skill.description, snippet: snippet(skill.description, query), provenance: 'skill', privacy_label: 'offline_local', updated_at: skill.updated_at || skill.created_at, record: skill }); }
  return out.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')) || a.title.localeCompare(b.title));
}

