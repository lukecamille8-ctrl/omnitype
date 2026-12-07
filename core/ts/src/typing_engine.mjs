/**
 * OmniType Offline Typing, Autocorrect & Correction Lock Engine (Section 2.6)
 */

const COMMON_CORRECTIONS = {
  teh: 'the',
  recieve: 'receive',
  seperate: 'separate',
  occured: 'occurred',
  definately: 'definitely',
  wich: 'which',
  untill: 'until',
  thier: 'their',
  becuase: 'because',
  omnitpye: 'OmniType',
};

const BASE_VOCAB = [
  'OmniType', 'the', 'thank', 'thanks', 'tomorrow', 'today', 'translate', 'meeting',
  'report', 'please', 'project', 'privacy', 'keyboard', 'receive', 'separate',
  'schedule', 'summary', 'document', 'question', 'confirm', 'attachment',
];

export class TypingEngine {
  constructor({ mode = 'balanced', personalDictionary = [] } = {}) {
    this.mode = mode; // 'off' | 'suggest_only' | 'conservative' | 'balanced' | 'aggressive'
    this.personalDictionary = new Set(personalDictionary.map((w) => w.toLowerCase()));
    this.lockedCorrections = new Set(); // Correction Lock: rejected corrections won't reapply
  }

  addToPersonalDictionary(word) {
    if (word && word.trim()) this.personalDictionary.add(word.trim().toLowerCase());
  }

  getSuggestions(prefix, policy = { restrictedMode: false }) {
    if (policy.restrictedMode) return [];
    const p = (prefix ?? '').trim().toLowerCase();
    if (!p) return ['The', 'I', 'Please'];
    const candidates = new Set();
    if (COMMON_CORRECTIONS[p] && !this.lockedCorrections.has(p)) {
      candidates.add(COMMON_CORRECTIONS[p]);
    }
    for (const w of [...this.personalDictionary, ...BASE_VOCAB]) {
      if (w.toLowerCase().startsWith(p) && w.toLowerCase() !== p) {
        candidates.add(w);
      }
      if (candidates.size >= 3) break;
    }
    return Array.from(candidates).slice(0, 3);
  }

  commitWord(word, policy = { restrictedMode: false }) {
    const clean = word ?? '';
    const lower = clean.toLowerCase();
    if (
      policy.restrictedMode ||
      this.mode === 'off' ||
      this.mode === 'suggest_only' ||
      this.personalDictionary.has(lower) ||
      this.lockedCorrections.has(lower)
    ) {
      return { output: clean, autocorrected: false, original: clean };
    }
    const replacement = COMMON_CORRECTIONS[lower];
    if (replacement) {
      return { output: replacement, autocorrected: true, original: clean };
    }
    return { output: clean, autocorrected: false, original: clean };
  }

  /**
   * Correction Lock (Section 2.6): restores original word and prevents immediate re-correction.
   */
  restoreRejectedCorrection(originalWord) {
    if (originalWord) this.lockedCorrections.add(originalWord.toLowerCase());
    return originalWord;
  }
}
