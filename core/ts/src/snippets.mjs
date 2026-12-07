/**
 * Septante v1 — Snippets, Text Expansion & Dynamic Placeholders (Section 12.5)
 */

export class SnippetManager {
  constructor() {
    this.snippets = [
      { shortcut: '/signature', title: 'Email Signature', template: 'Best regards,\n{name}\n{email}', tags: ['email'] },
      { shortcut: '/meeting', title: 'Meeting Follow-up', template: 'Thanks for meeting on {date}. Here are our next steps:\n- ', tags: ['work'] },
      { shortcut: '/invoice', title: 'Invoice Note', template: 'Invoice #{ref} — Amount due: {amount} by {deadline}.', tags: ['finance'] },
      { shortcut: '/address', title: 'Mailing Address', template: '{name}\n{address}', tags: ['personal'] },
    ];
  }

  addSnippet({ shortcut, title, template, tags = [] }) {
    const cleanShortcut = shortcut.startsWith('/') ? shortcut : `/${shortcut}`;
    const item = { shortcut: cleanShortcut, title, template, tags };
    this.snippets.push(item);
    return item;
  }

  findByShortcut(shortcut) {
    return this.snippets.find((s) => s.shortcut.toLowerCase() === (shortcut ?? '').trim().toLowerCase()) || null;
  }

  /**
   * Resolves dynamic variables and validates missing placeholders before insertion.
   */
  renderPreview(shortcutOrTemplate, vars = {}) {
    const found = this.findByShortcut(shortcutOrTemplate);
    const raw = found ? found.template : shortcutOrTemplate;
    const now = new Date();
    const defaults = {
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 5),
      ...vars,
    };
    const missing = [];
    const rendered = raw.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
      if (defaults[key] !== undefined && defaults[key] !== '') return String(defaults[key]);
      missing.push(key);
      return `{${key}}`;
    });
    return { rendered, missingVariables: [...new Set(missing)], valid: missing.length === 0 };
  }
}
