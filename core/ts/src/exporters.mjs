/**
 * Septante v1 — Multi-Format Local Exporter (Section 8: DOCX, TXT, Markdown, HTML, CSV, JSON)
 */
import { generateDocx } from './docx.mjs';

export function exportClips(format, { title = 'Septante Export', clips = [] } = {}) {
  const fmt = (format || 'markdown').toLowerCase();
  switch (fmt) {
    case 'docx':
      return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', data: generateDocx({ title, clips }) };
    case 'txt':
      return {
        mime: 'text/plain; charset=utf-8',
        ext: 'txt',
        data: `${title}\n${'='.repeat(title.length)}\n\n` + clips.map((c) => `${c.title}\n${c.content}\n`).join('\n---\n\n'),
      };
    case 'markdown':
    case 'md':
      return {
        mime: 'text/markdown; charset=utf-8',
        ext: 'md',
        data: `# ${title}\n\n` + clips.map((c) => `## ${c.title}\n\n${c.content}\n`).join('\n---\n\n'),
      };
    case 'html': {
      const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const body = clips.map((c) => `<section><h2>${esc(c.title)}</h2><p>${esc(c.content).replace(/\n/g, '<br/>')}</p></section>`).join('\n');
      return {
        mime: 'text/html; charset=utf-8',
        ext: 'html',
        data: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body><h1>${esc(title)}</h1>${body}</body></html>`,
      };
    }
    case 'csv': {
      const csvEsc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
      const rows = ['title,collection,tags,created_at,content'];
      for (const c of clips) {
        rows.push([c.title, c.collection, (c.tags || []).join(';'), c.created_at, c.content].map(csvEsc).join(','));
      }
      return { mime: 'text/csv; charset=utf-8', ext: 'csv', data: rows.join('\n') };
    }
    case 'json':
      return { mime: 'application/json; charset=utf-8', ext: 'json', data: JSON.stringify({ title, exportedAt: new Date().toISOString(), clips }, null, 2) };
    default:
      throw new Error(`Unsupported export format: ${format}`);
  }
}
