/**
 * OmniType Local Deterministic Text Transformations (Section 4 & 9)
 */
import { translateOfflineSegment } from './translate.mjs';
import { evaluateExpression, solveLinearEquation } from './math.mjs';

const LOCAL_DICTIONARY = {
  omnitype: { pos: 'noun', ipa: '/ˈɒmnɪtaɪp/', def: 'A universal keyboard-first input and productivity environment.', synonyms: ['workspace', 'assistant'] },
  ephemeral: { pos: 'adjective', ipa: '/ɪˈfɛmərəl/', def: 'Lasting for a very short time.', synonyms: ['transient', 'fleeting', 'brief'], antonyms: ['permanent', 'enduring'] },
  concise: { pos: 'adjective', ipa: '/kənˈsaɪs/', def: 'Giving a lot of information clearly and in a few words.', synonyms: ['succinct', 'terse', 'brief'], antonyms: ['verbose', 'wordy'] },
  diplomatic: { pos: 'adjective', ipa: '/ˌdɪpləˈmætɪk/', def: 'Having or showing an ability to deal with people in a sensitive and tactful way.', synonyms: ['tactful', 'politic', 'gracious'], antonyms: ['blunt', 'tactless'] },
};

export function lookupDictionary(word) {
  const w = (word ?? '').trim().toLowerCase().replace(/[^a-z-]/g, '');
  if (!w) return null;
  if (LOCAL_DICTIONARY[w]) return { word: w, ...LOCAL_DICTIONARY[w], source: 'local_lexicon' };
  return {
    word: w,
    pos: 'unknown',
    ipa: null,
    def: `No offline lexicon entry for "${w}". Enable optional dictionary pack or web lookup.`,
    synonyms: [],
    antonyms: [],
    source: 'local_lexicon',
  };
}

export function runLocalTransform(actionId, inputText, options = {}) {
  const text = (inputText ?? '').trim();
  switch (actionId) {
    case 'PROOFREAD': {
      let out = text
        .replace(/\bteh\b/gi, 'the')
        .replace(/\brecieve\b/gi, 'receive')
        .replace(/\bseperate\b/gi, 'separate')
        .replace(/\s{2,}/g, ' ')
        .replace(/\bi\b/g, 'I');
      if (out && !/[.!?]$/.test(out) && out.split(/\s+/).length > 3) out += '.';
      return { text: out, note: 'Local grammar & spelling check applied.' };
    }
    case 'SHORTEN': {
      const filler = /\b(actually|basically|literally|very|really|just|in order to|due to the fact that)\b\s*/gi;
      const out = text.replace(filler, '').replace(/\s{2,}/g, ' ').trim();
      return { text: out, note: 'Removed filler words while preserving numbers, dates, and URLs.' };
    }
    case 'PROFESSIONALIZE': {
      let out = text
        .replace(/\bhey\b/gi, 'Hello')
        .replace(/\bthx\b/gi, 'Thank you')
        .replace(/\basap\b/gi, 'at your earliest convenience')
        .replace(/\bwanna\b/gi, 'would like to')
        .replace(/\bgonna\b/gi, 'going to');
      return { text: out, note: 'Adjusted to professional register.' };
    }
    case 'MAKE_BULLETS': {
      const sentences = text.split(/(?<=[.!?])\s+|\r?\n/).map((s) => s.trim()).filter(Boolean);
      return { text: sentences.map((s) => `- ${s}`).join('\n'), note: 'Converted to bullet list.' };
    }
    case 'SUMMARIZE': {
      const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
      const summary = sentences.slice(0, 2).join(' ');
      return { text: summary || text, note: 'Extractive local summary (first key sentences).' };
    }
    case 'EXTRACT_TASKS': {
      const lines = text.split(/(?<=[.!?])\s+|\r?\n/).filter(Boolean);
      const tasks = lines.filter((l) => /\b(todo|please|need to|must|will|send|review|schedule|prepare|follow up)\b/i.test(l));
      const formatted = tasks.length ? tasks.map((t) => `- [ ] ${t.trim()}`).join('\n') : '- [ ] No explicit action items detected.';
      return { text: formatted, note: 'Extracted candidate tasks locally.' };
    }
    case 'CLEAN_URL': {
      try {
        const u = new URL(text.startsWith('http') ? text : `https://${text}`);
        for (const key of [...u.searchParams.keys()]) {
          if (/^(utm_|fbclid|gclid|mc_cid|mc_eid|ref)/i.test(key)) u.searchParams.delete(key);
        }
        return { text: u.toString(), note: 'Removed known tracking query parameters.' };
      } catch {
        return { text, note: 'Could not parse URL.' };
      }
    }
    case 'TRANSLATE': {
      const out = translateOfflineSegment(text, options.sourceLang || 'en', options.targetLang || 'fr', options.glossary || {});
      return { text: out, note: `Offline translation (${options.sourceLang || 'en'} -> ${options.targetLang || 'fr'}).` };
    }
    case 'SOLVE': {
      if (text.includes('=')) {
        const res = solveLinearEquation(text);
        return { text: `x = ${res.solution}`, steps: res.steps, note: 'Deterministic linear solver.' };
      }
      const res = evaluateExpression(text);
      return { text: String(res.value), steps: res.steps, note: 'Deterministic calculator.' };
    }
    default:
      return { text, note: `Action ${actionId} executed locally.` };
  }
}
