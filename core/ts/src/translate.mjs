/**
 * Septante v1 Translation Engine (Section 5)
 * Separate source/target buffers, request-ID staleness guard, auto-detect, formality, back-translation & transliteration.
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
  'en->pt': {
    'hello': 'olá',
    'thank you': 'obrigado',
    'please': 'por favor',
    'yes': 'sim',
    'no': 'não',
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

export function autoDetectLanguage(text) {
  const s = (text ?? '').trim();
  if (!s) return { lang: 'en', confidence: 0.5 };
  if (/[\u0600-\u06FF]/.test(s)) return { lang: 'ar', confidence: 0.96 };
  if (/\b(bonjour|merci|avec|pour|vous|est|demain|aujourd)\b/i.test(s)) return { lang: 'fr', confidence: 0.88 };
  if (/\b(hola|gracias|buenos|por favor|mañana)\b/i.test(s)) return { lang: 'es', confidence: 0.88 };
  if (/\b(hallo|danke|bitte|guten|und)\b/i.test(s)) return { lang: 'de', confidence: 0.86 };
  if (/\b(olá|obrigado|bom dia|não)\b/i.test(s)) return { lang: 'pt', confidence: 0.85 };
  return { lang: 'en', confidence: 0.8 };
}

const AR_TO_LATIN = {
  'ا': 'a', 'أ': 'a', 'إ': 'i', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh',
  'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't',
  'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n',
  'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a', 'ة': 'a', 'ء': "'",
};

export function transliterateToLatin(text) {
  return [...(text ?? '')].map((ch) => AR_TO_LATIN[ch] ?? ch).join('');
}

export function translateOfflineSegment(text, sourceLang = 'en', targetLang = 'fr', glossary = {}, options = {}) {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return '';
  const src = sourceLang === 'auto' ? autoDetectLanguage(trimmed).lang : sourceLang;
  if (src === targetLang) return trimmed;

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

  const pair = `${src}->${targetLang}`;
  const dict = OFFLINE_PHRASEBOOK[pair] || {};
  const lower = masked.toLowerCase();

  let translated;
  if (dict[lower]) {
    translated = dict[lower];
  } else {
    const words = masked.split(/\s+/);
    let anyMapped = false;
    const mapped = words.map((w) => {
      const clean = w.toLowerCase().replace(/[.,!?;:]+$/, '');
      const punct = w.slice(clean.length);
      if (dict[clean]) { anyMapped = true; return dict[clean] + punct; }
      return w;
    });
    const toneTag = options.tone && options.tone !== 'neutral' ? `/${options.tone}` : '';
    translated = anyMapped ? mapped.join(' ') : `[${targetLang.toUpperCase()}${toneTag} offline] ${masked}`;
  }

  for (const { token, replacement } of placeholders) {
    translated = translated.replace(token, replacement);
  }
  return translated;
}

export class TranslationComposer {
  constructor({ sourceLang = 'en', targetLang = 'fr', mode = 'composer', tone = 'neutral', glossary = {} } = {}) {
    this.sourceLang = sourceLang;
    this.targetLang = targetLang;
    this.mode = mode; // 'composer' | 'preview'
    this.tone = tone; // 'formal' | 'neutral' | 'informal'
    this.glossary = glossary;
    this.sourceBuffer = '';
    this.targetBuffer = '';
    this.latestRequestId = 0;
  }

  swapLanguages() {
    if (this.sourceLang === 'auto') this.sourceLang = 'en';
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
      translateOfflineSegment(seg, this.sourceLang, this.targetLang, this.glossary, { tone: this.tone })
    );
    const candidateTarget = translatedSegments.filter(Boolean).join(' ');
    const res = this.applyTranslationResponse(reqId, candidateTarget);
    return {
      ...res,
      backTranslation: translateOfflineSegment(candidateTarget, this.targetLang, this.sourceLang === 'auto' ? 'en' : this.sourceLang, this.glossary),
      transliteration: RTL_LANGS.has(this.targetLang) ? transliterateToLatin(candidateTarget) : null,
    };
  }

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
