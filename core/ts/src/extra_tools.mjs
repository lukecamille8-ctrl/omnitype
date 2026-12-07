/**
 * Septante v1 — Deep Local Pain-Point Solvers & Utility Runners
 */

export function convertCase(text, style = 'title') {
  const s = text ?? '';
  switch (style) {
    case 'upper': return s.toUpperCase();
    case 'lower': return s.toLowerCase();
    case 'title': return s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    case 'camel': {
      const words = s.trim().split(/[^a-zA-Z0-9]+/).filter(Boolean);
      return words.map((w, i) => i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
    }
    case 'slug': return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    default: return s;
  }
}

export function countTextStats(text) {
  const s = text ?? '';
  const words = s.trim() ? s.trim().split(/\s+/).length : 0;
  const chars = s.length;
  const charsNoSpaces = s.replace(/\s/g, '').length;
  const lines = s ? s.split(/\r?\n/).length : 0;
  const readingMinutes = Math.max(1, Math.ceil(words / 200));
  return { words, chars, charsNoSpaces, lines, readingMinutes };
}

export function deduplicateLines(text, sort = false) {
  const lines = (text ?? '').split(/\r?\n/).map((l) => l.trimEnd());
  const unique = [...new Set(lines.filter((l) => l.length > 0))];
  if (sort) unique.sort((a, b) => a.localeCompare(b));
  return unique.join('\n');
}

export function cleanWhitespace(text) {
  return (text ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export function maskSensitivePII(text) {
  return (text ?? '')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]')
    .replace(/\b(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2})[- ]?\d{4}[- ]?\d{4}[- ]?\d{3,4}\b/g, '[CARD_REDACTED]')
    .replace(/\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g, '[API_KEY_REDACTED]');
}

export function toRomanNumeral(num) {
  const n = Math.floor(Number(num));
  if (!Number.isFinite(n) || n <= 0 || n >= 4000) throw new Error('Enter an integer between 1 and 3999');
  const map = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of map) {
    while (rem >= val) { out += sym; rem -= val; }
  }
  return out;
}

export function hexToRgb(hex) {
  const clean = (hex ?? '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) throw new Error('Invalid 6-digit HEX color (e.g. #3B82F6)');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return { r, g, b, css: `rgb(${r}, ${g}, ${b})` };
}
