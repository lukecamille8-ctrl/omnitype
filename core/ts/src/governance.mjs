/**
 * Septante v1 — Model Registry, Feedback Lifecycle, Work/Travel Formatters & Music Chord Tools
 * Covers Sections 12.4, 13.3, 14.4, 16, 31, and 32.
 */
import { scrubTelemetry } from './privacy.mjs';

export class ModelRegistry {
  constructor() {
    this.models = [
      {
        model_id: 'septante-lexicon-en',
        version: '1.0.0',
        license: 'MIT',
        source: 'Built-in Local Lexicon',
        checksum_sha256: 'e3b0c44298fc1c149afbf4c8996fb924',
        size_bytes: 245_000,
        tasks: ['dictionary', 'autocorrect'],
        languages: ['en'],
        status: 'installed',
      },
      {
        model_id: 'septante-pack-fr-en',
        version: '1.2.0',
        license: 'Apache-2.0',
        source: 'Septante Language Pack',
        checksum_sha256: '8a9b2f1098fc1c149afbf4c8996fb900',
        size_bytes: 18_400_000,
        tasks: ['translation'],
        languages: ['fr', 'en'],
        status: 'available',
      },
      {
        model_id: 'septante-pack-ar-en',
        version: '1.1.0',
        license: 'Apache-2.0',
        source: 'Septante Language Pack',
        checksum_sha256: '4d2c1a0098fc1c149afbf4c8996fb911',
        size_bytes: 21_000_000,
        tasks: ['translation', 'transliteration'],
        languages: ['ar', 'en'],
        status: 'available',
      },
    ];
  }

  installModel(modelId, { wifiConnected = true, wifiOnly = true, freeBytes = 500_000_000 } = {}) {
    const m = this.models.find((x) => x.model_id === modelId);
    if (!m) throw new Error(`Unknown model: ${modelId}`);
    if (wifiOnly && !wifiConnected) return { installed: false, reason: 'wifi_required' };
    if (freeBytes < m.size_bytes) return { installed: false, reason: 'insufficient_storage' };
    m.status = 'installed';
    return { installed: true, model: m };
  }

  removeModel(modelId) {
    const m = this.models.find((x) => x.model_id === modelId);
    if (m) m.status = 'available';
    return m;
  }
}

export class FeedbackManager {
  constructor() {
    this.items = [];
  }

  submit({ theme, summary, attachDiagnostics = false, diagnostics = {}, includeRawText = false }) {
    if (includeRawText) throw new Error('Raw typed text is prohibited in feedback submissions by default.');
    const ticket = {
      ticket_id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      theme: theme || 'general',
      summary: (summary ?? '').slice(0, 300),
      status: 'submitted',
      votes: 1,
      diagnostics: attachDiagnostics ? scrubTelemetry(diagnostics) : null,
      created_at: new Date().toISOString(),
    };
    this.items.unshift(ticket);
    return ticket;
  }

  upvote(ticketId) {
    const t = this.items.find((x) => x.ticket_id === ticketId);
    if (t) t.votes += 1;
    return t;
  }
}

export function formatMeetingMinutes(rawNotes, title = 'Meeting Minutes') {
  const lines = (rawNotes ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const actions = lines.filter((l) => /\b(will|todo|action|follow up|send|review)\b/i.test(l));
  const decisions = lines.filter((l) => /\b(decided|agreed|approved|confirmed)\b/i.test(l));
  return [
    `# ${title}`,
    `Date: ${new Date().toISOString().slice(0, 10)}`,
    '',
    '## Decisions',
    ...(decisions.length ? decisions.map((d) => `- ${d}`) : ['- None captured']),
    '',
    '## Action Items',
    ...(actions.length ? actions.map((a) => `- [ ] ${a}`) : ['- [ ] None captured']),
    '',
    '## Notes',
    ...lines.map((l) => `- ${l}`),
  ].join('\n');
}

export function buildPackingList(days = 3, climate = 'mild') {
  const base = ['Passport / ID', 'Phone & Charger', 'Medications', `${days + 1}x Tops`, `${days + 1}x Underwear/Socks`];
  if (climate === 'cold') base.push('Warm Coat', 'Gloves & Beanie');
  else if (climate === 'rain') base.push('Umbrella / Rain Jacket');
  else base.push('Sunglasses');
  return base.map((item) => `- [ ] ${item}`).join('\n');
}

const CHORDS = {
  C: { notes: ['C', 'E', 'G'], freqs: [261.63, 329.63, 392.0], quality: 'Major triad' },
  Cm: { notes: ['C', 'Eb', 'G'], freqs: [261.63, 311.13, 392.0], quality: 'Minor triad' },
  G: { notes: ['G', 'B', 'D'], freqs: [392.0, 493.88, 587.33], quality: 'Major triad' },
  Am: { notes: ['A', 'C', 'E'], freqs: [440.0, 523.25, 659.25], quality: 'Minor triad' },
  F: { notes: ['F', 'A', 'C'], freqs: [349.23, 440.0, 523.25], quality: 'Major triad' },
  Dm: { notes: ['D', 'F', 'A'], freqs: [293.66, 349.23, 440.0], quality: 'Minor triad' },
};

export function lookupChord(symbol) {
  const key = (symbol ?? '').trim();
  if (CHORDS[key]) return { chord: key, ...CHORDS[key] };
  return { chord: key, notes: [], freqs: [], quality: 'Unknown offline chord (try C, Cm, G, Am, F, Dm)' };
}
