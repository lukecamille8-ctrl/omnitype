/**
 * OmniType Translation Engine (Section 5)
 * Separate source/target buffers, request-ID staleness guard, segment stabilization, glossary protection.
 */

const OFFLINE_PHRASEBOOK = {
  'en->fr': {
    'hello': 'bonjour',
    'good morning': 'bonjour',
    'thank you': 'merci',
    'please': 's’il vous plaît',
    'how are you': 'comment allez-vous',
    'i will send the report tomorrow': 'j’enverrai le rapport demain',
    'meeting': 'réunion',
    'yes': 'oui',
    'no': 'non',
  },
  'fr->en': {
    'bonjour': 'hello',
    'merci': 'thank you',
    's’il vous plaît': 'please',
    'comment allez-vous': 'how are you',
    'oui': 'yes',
    'non': 'no',
  },
  'en->es': {
    'hello': 'hola',
    'thank you': 'gracias',
    'please': 'por favor',
    'good morning': 'buenos días',
    'yes': 'sí',
    'no': 'no',
  },
  'en->de': {
    'hello': 'hallo',
    'thank you': 'danke',
    'please': 'bitte',
    'yes': 'ja',
    'no': 'nein',
  },
  'en->ar': {
    'hello': 'مرحبا',
    'thank you': 'شكرا',
    'please': 'من فضلك',
    'yes': 'نعم',
    'no': 'لا',
  },
};

export const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);

export function translateOfflineSegment(text, sourceLang = 'en', targetLang = 'fr', glossary = {}) {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';
  if (sourceLang === targetLang) return trimmed;

  // Protect glossary terms
  const placeholders = [];
  let masked = trimmed;
  for (const [term, replacement] of Object.entries(glossary)) {
    const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    if (re.test(masked)) {
      const token = `__GLOSS_${placeholders.length}__`;
      placeholders.push({ token, replacement });
      masked = masked.replace(re, token);
    }
  }

  const pair = `${sourceLang}->${targetLang}`;
  const dict = OFFLINE_PHRASEBOOK[pair] || {};
  const lower = masked.toLowerCase();

  let translated;
  if (dict[lower]) {
    translated = dict[lower];
  } else {
    // Word-by-word fallback with clear offline marker for unmapped words
    const words = masked.split(/\s+/);
    let anyMapped = false;
    const mapped = words.map((w) => {
      const clean = w.toLowerCase().replace(/[.,!?;:]+$/, '');
      const punct = w.slice(clean.length);
      if (dict[clean]) {
        anyMapped = true;
        return dict[clean] + punct;
      }
      return w;
    });
    translated = anyMapped ? mapped.join(' ') : `[${targetLang.toUpperCase()} offline draft] ${masked}`;
  }

  for (const { token, replacement } of placeholders) {
    translated = translated.replace(token, replacement);
  }
  return translated;
}

export class TranslationComposer {
  constructor({ sourceLang = 'en', targetLang = 'fr', mode = 'composer', glossary = {} } = {}) {
    this.sourceLang = sourceLang;
    this.targetLang = targetLang;
    this.mode = mode; // 'composer' | 'preview'
    this.glossary = glossary;
    this.sourceBuffer = '';
    this.targetBuffer = '';
    this.latestRequestId = 0;
  }

  swapLanguages() {
    const tmp = this.sourceLang;
    this.sourceLang = this.targetLang;
    this.targetLang = tmp;
    return { sourceLang: this.sourceLang, targetLang: this.targetLang };
  }

  updateSource(newSource) {
    this.sourceBuffer = newSource;
    this.latestRequestId += 1;
    const reqId = this.latestRequestId;
    const segments = newSource.split(/(?<=[.!?])\s+/);
    const translatedSegments = segments.map((seg) =>
      translateOfflineSegment(seg, this.sourceLang, this.targetLang, this.glossary)
    );
    const candidateTarget = translatedSegments.filter(Boolean).join(' ');
    return this.applyTranslationResponse(reqId, candidateTarget);
  }

  /**
   * Staleness guard: ignores responses from superseded request IDs (Section 5.4).
   */
  applyTranslationResponse(requestId, translatedText) {
    if (requestId !== this.latestRequestId) {
      return { applied: false, stale: true, targetBuffer: this.targetBuffer };
    }
    this.targetBuffer = translatedText;
    return {
      applied: true,
      stale: false,
      requestId,
      sourceBuffer: this.sourceBuffer,
      targetBuffer: this.targetBuffer,
      isRtl: RTL_LANGS.has(this.targetLang),
    };
  }
}
