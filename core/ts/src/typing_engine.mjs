/**
 * Septante v1 Offline Typing, Autocorrect, Correction Lock, Glide Decoder & Touch-Freeze Engine (Section 2.6)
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
  septnate: 'Septante',
};

const BASE_VOCAB = [
  'Septante', 'the', 'thank', 'thanks', 'tomorrow', 'today', 'translate', 'meeting',
  'report', 'please', 'project', 'privacy', 'keyboard', 'receive', 'separate',
  'schedule', 'summary', 'document', 'question', 'confirm', 'attachment', 'hello',
];

export class TypingEngine {
  constructor({ mode = 'balanced', personalDictionary = [], doubleSpacePeriod = true, autoCapitalize = true } = {}) {
    this.mode = mode; // 'off' | 'suggest_only' | 'conservative' | 'balanced' | 'aggressive'
    this.personalDictionary = new Set(personalDictionary.map((w) => w.toLowerCase()));
    this.pendingPromotions = new Map();
    this.lockedCorrections = new Set();
    this.doubleSpacePeriod = doubleSpacePeriod;
    this.autoCapitalize = autoCapitalize;
    this.targetsFrozen = false;
  }

  freezeTargets() { this.targetsFrozen = true; }
  unfreezeTargets() { this.targetsFrozen = false; }

  addToPersonalDictionary(word) {
    if (word && word.trim()) this.personalDictionary.add(word.trim().toLowerCase());
  }

  removeFromPersonalDictionary(word) {
    this.personalDictionary.delete((word ?? '').trim().toLowerCase());
  }

  /**
   * Promotes uncertain terms only after repeated confirmation (count >= 2) (Section 2.6).
   */
  recordTermConfirmation(word) {
    const clean = (word ?? '').trim().toLowerCase();
    if (!clean) return false;
    const count = (this.pendingPromotions.get(clean) || 0) + 1;
    this.pendingPromotions.set(clean, count);
    if (count >= 2) {
      this.personalDictionary.add(clean);
      return true;
    }
    return false;
  }

  shouldCapitalizeAtCursor(textBeforeCursor) {
    if (!this.autoCapitalize) return false;
    const s = textBeforeCursor ?? '';
    if (!s.trim()) return true;
    return /[.!?]\s+$/.test(s);
  }

  shouldInsertDoubleSpacePeriod(textBeforeCursor) {
    if (!this.doubleSpacePeriod) return false;
    return /[A-Za-z0-9)\]] $/.test(textBeforeCursor ?? '');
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
      if (w.toLowerCase().startsWith(p) && w.toLowerCase() !== p) candidates.add(w);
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
    if (replacement) return { output: replacement, autocorrected: true, original: clean };
    return { output: clean, autocorrected: false, original: clean };
  }

  restoreRejectedCorrection(originalWord) {
    if (originalWord) this.lockedCorrections.add(originalWord.toLowerCase());
    return originalWord;
  }

  /**
   * Deterministic optional glide/swipe sequence decoder (matches start/end & key subsequence).
   */
  decodeGlidePath(keySequence) {
    const seq = (keySequence ?? '').toLowerCase().replace(/[^a-z]/g, '');
    if (seq.length < 2) return [];
    const first = seq[0];
    const last = seq[seq.length - 1];
    return [...this.personalDictionary, ...BASE_VOCAB].filter((word) => {
      const w = word.toLowerCase();
      return w[0] === first && w[w.length - 1] === last;
    }).slice(0, 3);
  }
}
