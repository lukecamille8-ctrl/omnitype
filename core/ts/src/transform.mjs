/**
 * Septante v1 Local Deterministic Dictionary, Writing Assistant, Style Profile & Custom Instruction Engine (Section 4 & 9)
 */
import { translateOfflineSegment } from './translate.mjs';
import { evaluateExpression, solveLinearEquation, solveQuadraticEquation } from './math.mjs';
import { extractEntities } from './objects.mjs';

const LOCAL_DICTIONARY = {
  septante: {
    pos: 'noun / numeral', ipa: '/sɛp.tɑ̃t/', syllables: 'sep·tante',
    etymology: 'French regional (Belgian/Swiss) numeral for seventy; brand name of Septante v1 keyboard.',
    register: 'standard (BE/CH)',
    def: 'Seventy; also the universal privacy-first mobile keyboard powered by Septante AI.',
    synonyms: ['seventy', 'workspace'], antonyms: [],
    collocations: ['Septante v1', 'Septante AI'],
    examples: ['Type effortlessly with Septante v1.'],
    conjugation: null,
  },
  ephemeral: {
    pos: 'adjective', ipa: '/ɪˈfɛmərəl/', syllables: 'e·phem·er·al',
    etymology: 'Greek ephemeros ("lasting only a day").',
    register: 'formal / literary',
    def: 'Lasting for a very short time.',
    synonyms: ['transient', 'fleeting', 'brief'], antonyms: ['permanent', 'enduring'],
    collocations: ['ephemeral session', 'ephemeral message'],
    examples: ['Private mode uses an ephemeral discussion window.'],
    conjugation: null,
  },
  concise: {
    pos: 'adjective', ipa: '/kənˈsaɪs/', syllables: 'con·cise',
    etymology: 'Latin concisus ("cut short").',
    register: 'neutral / formal',
    def: 'Giving a lot of information clearly and in a few words.',
    synonyms: ['succinct', 'terse', 'brief'], antonyms: ['verbose', 'wordy'],
    collocations: ['concise summary', 'concise reply'],
    examples: ['Please write a concise executive summary.'],
    conjugation: null,
  },
  diplomatic: {
    pos: 'adjective', ipa: '/ˌdɪpləˈmætɪk/', syllables: 'dip·lo·mat·ic',
    etymology: 'Greek diploma ("folded document").',
    register: 'formal / professional',
    def: 'Having or showing an ability to deal with people in a sensitive and tactful way.',
    synonyms: ['tactful', 'politic', 'gracious'], antonyms: ['blunt', 'tactless'],
    collocations: ['diplomatic refusal', 'diplomatic tone'],
    examples: ['Send a diplomatic reply that preserves the relationship.'],
    conjugation: null,
  },
  write: {
    pos: 'verb', ipa: '/raɪt/', syllables: 'write',
    etymology: 'Old English writan ("to score, outline, draw").',
    register: 'neutral',
    def: 'Mark letters, words, or symbols on a surface or compose text.',
    synonyms: ['compose', 'draft', 'author'], antonyms: ['erase', 'delete'],
    collocations: ['write clearly', 'write a draft'],
    examples: ['Write faster and safer with local suggestions.'],
    conjugation: { present: 'write / writes', past: 'wrote', perfect: 'have written', future: 'will write' },
  },
};

export function lookupDictionary(word) {
  const w = (word ?? '').trim().toLowerCase().replace(/[^a-z-]/g, '');
  if (!w) return null;
  if (LOCAL_DICTIONARY[w]) return { word: w, ...LOCAL_DICTIONARY[w], source: 'local_lexicon' };
  return {
    word: w, pos: 'unknown', ipa: null, syllables: w, etymology: null, register: 'general',
    def: `No offline lexicon entry for "${w}". Enable optional dictionary pack or web lookup.`,
    synonyms: [], antonyms: [], collocations: [], examples: [], conjugation: null, source: 'local_lexicon',
  };
}

export function applyStyleProfile(text, profile = {}) {
  let out = text ?? '';
  for (const word of profile.avoidedWords || []) {
    if (word.trim()) {
      out = out.replace(new RegExp(`\\b${word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), '');
    }
  }
  if (profile.regionalSpelling === 'uk') {
    out = out.replace(/\bcolor\b/gi, 'colour').replace(/\borganize\b/gi, 'organise').replace(/\bcenter\b/gi, 'centre');
  } else if (profile.regionalSpelling === 'us') {
    out = out.replace(/\bcolour\b/gi, 'color').replace(/\borganise\b/gi, 'organize').replace(/\bcentre\b/gi, 'center');
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

export function runLocalTransform(actionId, inputText, options = {}) {
  const text = (inputText ?? '').trim();
  switch (actionId) {
    case 'PROOFREAD': {
      let out = text
        .replace(/\bteh\b/gi, 'the')
        .replace(/\brecieve\b/gi, 'receive')
        .replace(/\bseperate\b/gi, 'separate')
        .replace(/\bpls\b/gi, 'please')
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
    case 'EXPAND': {
      return { text: `${text}\n\nKey context & next steps:\n- Clarify objective and owners.\n- Confirm dates and deliverables.`, note: 'Added structured elaboration template.' };
    }
    case 'REWRITE':
    case 'PROFESSIONALIZE': {
      const out = text
        .replace(/\bhey\b/gi, 'Hello')
        .replace(/\bpls\b/gi, 'please')
        .replace(/\bthx\b/gi, 'Thank you')
        .replace(/\basap\b/gi, 'at your earliest convenience')
        .replace(/\bwanna\b/gi, 'would like to')
        .replace(/\bgonna\b/gi, 'going to');
      return { text: out, note: 'Adjusted to clear professional register.' };
    }
    case 'CHANGE_TONE': {
      const tone = (options.tone || 'diplomatic').toLowerCase();
      if (tone === 'diplomatic') {
        return { text: `Thank you for sharing this. To move forward smoothly: ${text}`, note: 'Applied diplomatic framing.' };
      }
      if (tone === 'empathetic') {
        return { text: `I completely understand where you are coming from. ${text}`, note: 'Applied empathetic framing.' };
      }
      if (tone === 'assertive') {
        return { text: `To be clear on next steps: ${text}`, note: 'Applied clear assertive framing.' };
      }
      return { text, note: `Tone "${tone}" applied.` };
    }
    case 'SIMPLIFY': {
      const out = text
        .replace(/\butilize\b/gi, 'use')
        .replace(/\bcommence\b/gi, 'start')
        .replace(/\bterminate\b/gi, 'end')
        .replace(/\bapproximately\b/gi, 'about');
      return { text: out, note: 'Simplified vocabulary for easier reading.' };
    }
    case 'DRAFT_REPLY': {
      return {
        text: `Hello,\n\nThank you for your note regarding "${text.slice(0, 50)}${text.length > 50 ? '…' : ''}". I have received this and will follow up shortly.\n\nBest regards,`,
        note: 'Generated polite draft reply.',
      };
    }
    case 'IMPROVE_SUBJECT': {
      const clean = text.replace(/^subject:\s*/i, '').split(/[.!?\n]/)[0].trim().slice(0, 60);
      return { text: `Subject: Update — ${clean}`, note: 'Generated concise email subject line.' };
    }
    case 'MAKE_BULLETS': {
      const sentences = text.split(/(?<=[.!?])\s+|\r?\n/).map((s) => s.trim()).filter(Boolean);
      return { text: sentences.map((s) => `- ${s}`).join('\n'), note: 'Converted to bullet list.' };
    }
    case 'SUMMARIZE': {
      const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
      return { text: sentences.slice(0, 2).join(' ') || text, note: 'Extractive local summary.' };
    }
    case 'EXTRACT_TASKS': {
      const lines = text.split(/(?<=[.!?])\s+|\r?\n/).filter(Boolean);
      const tasks = lines.filter((l) => /\b(todo|please|need to|must|will|send|review|schedule|prepare|follow up|asap)\b/i.test(l));
      const formatted = tasks.length ? tasks.map((t) => `- [ ] ${t.trim()}`).join('\n') : '- [ ] No explicit action items detected.';
      return { text: formatted, note: 'Extracted candidate tasks locally.' };
    }
    case 'EXTRACT_ENTITIES': {
      const e = extractEntities(text);
      const summary = [
        `Names: ${e.names.join(', ') || 'none'}`,
        `Dates: ${e.dates.join(', ') || 'none'}`,
        `Amounts: ${e.amounts.join(', ') || 'none'}`,
        `URLs: ${e.urls.join(', ') || 'none'}`,
        `Emails: ${e.emails.join(', ') || 'none'}`,
      ].join('\n');
      return { text: summary, note: 'Extracted structured entities locally.' };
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
    case 'FORMAT_CODE': {
      try {
        return { text: JSON.stringify(JSON.parse(text), null, 2), note: 'Formatted valid JSON.' };
      } catch {
        return { text: text.replace(/;\s*/g, ';\n').trim(), note: 'Basic code formatting applied.' };
      }
    }
    case 'TABLE_TO_CSV': {
      const rows = text.split(/\r?\n/).filter((r) => !/^\|[-:\s|]+\|$/.test(r.trim()));
      const csv = rows.map((r) =>
        r.replace(/^\||\|$/g, '').split('|').map((c) => `"${c.trim().replace(/"/g, '""')}"`).join(',')
      ).join('\n');
      return { text: csv, note: 'Converted Markdown table to CSV.' };
    }
    case 'TRANSLATE': {
      const out = translateOfflineSegment(text, options.sourceLang || 'en', options.targetLang || 'fr', options.glossary || {});
      return { text: out, note: `Offline translation (${options.sourceLang || 'en'} -> ${options.targetLang || 'fr'}).` };
    }
    case 'SOLVE': {
      if (text.includes('x^2') && text.includes('=')) {
        const res = solveQuadraticEquation(text);
        return { text: `Roots: ${res.roots.join(', ')}`, steps: res.steps, note: 'Deterministic quadratic solver.' };
      }
      if (text.includes('=')) {
        const res = solveLinearEquation(text);
        return { text: `x = ${res.solution}`, steps: res.steps, note: 'Deterministic linear solver.' };
      }
      const res = evaluateExpression(text);
      return { text: String(res.value), steps: res.steps, note: 'Deterministic calculator.' };
    }
    case 'DEFINE': {
      const d = lookupDictionary(text.split(/\s+/)[0]);
      return { text: `${d.word} (${d.pos} ${d.ipa || ''}): ${d.def}`, note: 'Local lexicon lookup.' };
    }
    case 'EXPLAIN': {
      return { text: `Explanation (local): "${text.slice(0, 120)}${text.length > 120 ? '…' : ''}" — contains ${text.split(/\s+/).length} words.`, note: 'Local structural summary.' };
    }
    default:
      return { text, note: `Action ${actionId} executed locally.` };
  }
}

/**
 * Executes compound natural-language custom instructions locally (Section 4.4).
 */
export function runCustomInstruction(instruction, inputText, options = {}) {
  const inst = (instruction ?? '').toLowerCase();
  let current = inputText ?? '';
  const applied = [];

  if (/\b(proofread|grammar|spelling|fix)\b/.test(inst)) {
    current = runLocalTransform('PROOFREAD', current).text;
    applied.push('PROOFREAD');
  }
  if (/\b(shorter|concise|shorten)\b/.test(inst)) {
    current = runLocalTransform('SHORTEN', current).text;
    applied.push('SHORTEN');
  }
  if (/\b(formal|executive|professional)\b/.test(inst)) {
    current = runLocalTransform('PROFESSIONALIZE', current).text;
    applied.push('PROFESSIONALIZE');
  }
  if (/\bdiplomatic\b/.test(inst)) {
    current = runLocalTransform('CHANGE_TONE', current, { tone: 'diplomatic' }).text;
    applied.push('CHANGE_TONE(diplomatic)');
  }
  if (/\b(12-year-old|simple|simplify)\b/.test(inst)) {
    current = runLocalTransform('SIMPLIFY', current).text;
    applied.push('SIMPLIFY');
  }
  if (/\b(extract|name|date|amount)\b/.test(inst)) {
    current = runLocalTransform('EXTRACT_ENTITIES', current).text;
    applied.push('EXTRACT_ENTITIES');
  }
  if (/\bbullet/.test(inst)) {
    current = runLocalTransform('MAKE_BULLETS', current).text;
    applied.push('MAKE_BULLETS');
  }
  if (/\btranslate\b|\bfrench\b|\bspanish\b|\bgerman\b|\barabic\b/.test(inst)) {
    const targetLang = /spanish/.test(inst) ? 'es' : /german/.test(inst) ? 'de' : /arabic/.test(inst) ? 'ar' : /portuguese/.test(inst) ? 'pt' : 'fr';
    current = runLocalTransform('TRANSLATE', current, { sourceLang: options.sourceLang || 'en', targetLang }).text;
    applied.push(`TRANSLATE(${targetLang})`);
  }

  return {
    text: current,
    stepsApplied: applied,
    note: applied.length ? `Applied chained local actions: ${applied.join(' → ')}` : 'No matching local rule; connect optional cloud provider for open-ended generation.',
  };
}
