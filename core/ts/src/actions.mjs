/**
 * OmniType Action Engine — Typed Action Catalog, Contextual Recommender & Capability Search
 */

export const ACTION_CATALOG = [
  { id: 'DEFINE', label: 'Define', category: 'language', networkRequired: false, reversible: false, keywords: ['dictionary', 'meaning', 'word', 'french', 'english'] },
  { id: 'SYNONYMS', label: 'Synonyms', category: 'language', networkRequired: false, reversible: false, keywords: ['thesaurus', 'similar', 'words'] },
  { id: 'PRONOUNCE', label: 'Pronounce', category: 'language', networkRequired: false, reversible: false, keywords: ['ipa', 'audio', 'speak', 'french'] },
  { id: 'TRANSLATE', label: 'Translate', category: 'language', networkRequired: false, reversible: true, keywords: ['french', 'spanish', 'portuguese', 'german', 'arabic', 'language', 'multilingual'] },
  { id: 'PROOFREAD', label: 'Proofread', category: 'writing', networkRequired: false, reversible: true, keywords: ['grammar', 'spelling', 'fix', 'correct'] },
  { id: 'REWRITE', label: 'Rewrite', category: 'writing', networkRequired: false, reversible: true, keywords: ['clarity', 'tone', 'professional', 'diplomatic'] },
  { id: 'SHORTEN', label: 'Shorten', category: 'writing', networkRequired: false, reversible: true, keywords: ['concise', 'brief'] },
  { id: 'EXPAND', label: 'Expand', category: 'writing', networkRequired: false, reversible: true, keywords: ['elaborate', 'longer'] },
  { id: 'SUMMARIZE', label: 'Summarize', category: 'writing', networkRequired: false, reversible: true, keywords: ['tldr', 'bullets', 'summary'] },
  { id: 'MAKE_BULLETS', label: 'Make bullets', category: 'format', networkRequired: false, reversible: true, keywords: ['list', 'checklist'] },
  { id: 'EXTRACT_TASKS', label: 'Extract tasks', category: 'productivity', networkRequired: false, reversible: false, keywords: ['todo', 'action items', 'checklist'] },
  { id: 'PROFESSIONALIZE', label: 'Professionalize', category: 'writing', networkRequired: false, reversible: true, keywords: ['email', 'executive', 'formal'] },
  { id: 'DRAFT_REPLY', label: 'Draft reply', category: 'communication', networkRequired: false, reversible: true, keywords: ['email', 'message', 'respond'] },
  { id: 'SOLVE', label: 'Solve', category: 'math', networkRequired: false, reversible: false, keywords: ['equation', 'algebra', 'calculate', 'math'] },
  { id: 'CONVERT', label: 'Convert', category: 'math', networkRequired: false, reversible: false, keywords: ['units', 'currency', 'percent', 'date', 'timezone'] },
  { id: 'CLEAN_URL', label: 'Clean tracking params', category: 'utility', networkRequired: false, reversible: true, keywords: ['url', 'link', 'utm', 'privacy'] },
  { id: 'EXPLAIN', label: 'Explain', category: 'knowledge', networkRequired: false, reversible: false, keywords: ['code', 'concept', 'simplify'] },
  { id: 'FORMAT_CODE', label: 'Format', category: 'developer', networkRequired: false, reversible: true, keywords: ['code', 'json', 'csv', 'markdown'] },
  { id: 'TABLE_TO_CSV', label: 'Convert to CSV', category: 'data', networkRequired: false, reversible: true, keywords: ['table', 'markdown', 'csv'] },
  { id: 'SAVE_CLIP', label: 'Save to Clipboard Vault', category: 'clipboard', networkRequired: false, reversible: false, keywords: ['clip', 'vault', 'pin', 'save'] },
  { id: 'EXPORT_DOCX', label: 'Export DOCX', category: 'export', networkRequired: false, reversible: false, keywords: ['word', 'document', 'ooxml', 'export'] },
  { id: 'CALCULATOR', label: 'Calculator', category: 'math', networkRequired: false, reversible: false, keywords: ['math', 'scientific', 'percent'] },
  { id: 'LANGUAGE_LAYOUT', label: 'Language layout', category: 'keyboard', networkRequired: false, reversible: false, keywords: ['french', 'qwerty', 'azerty', 'layout', 'keyboard'] },
];

const RECOMMENDATIONS_BY_TYPE = {
  word: ['DEFINE', 'SYNONYMS', 'TRANSLATE', 'PRONOUNCE', 'SAVE_CLIP'],
  sentence: ['PROOFREAD', 'TRANSLATE', 'REWRITE', 'SHORTEN', 'EXPLAIN'],
  paragraph: ['SUMMARIZE', 'MAKE_BULLETS', 'EXTRACT_TASKS', 'TRANSLATE', 'SHORTEN'],
  email: ['PROFESSIONALIZE', 'DRAFT_REPLY', 'SUMMARIZE', 'EXTRACT_TASKS', 'TRANSLATE'],
  url: ['CLEAN_URL', 'SAVE_CLIP', 'EXPLAIN'],
  address: ['SAVE_CLIP', 'FORMAT_CODE'],
  date: ['CONVERT', 'SAVE_CLIP'],
  money: ['CONVERT', 'CALCULATOR', 'SAVE_CLIP'],
  number: ['CALCULATOR', 'CONVERT', 'SAVE_CLIP'],
  equation: ['SOLVE', 'EXPLAIN', 'SAVE_CLIP'],
  code: ['EXPLAIN', 'FORMAT_CODE', 'SAVE_CLIP'],
  table: ['TABLE_TO_CSV', 'SUMMARIZE', 'EXPORT_DOCX'],
  empty: ['CALCULATOR', 'TRANSLATE', 'SAVE_CLIP', 'EXPORT_DOCX'],
};

/**
 * Returns top 3 recommendations + full list, respecting restrictedMode (Section 4.5).
 */
export function recommendActions(objectType, policy = { restrictedMode: false }) {
  if (policy.restrictedMode) {
    return {
      top3: [],
      all: [],
      disabledReason: policy.reason || 'Actions disabled in secure/password field.',
    };
  }
  const ids = RECOMMENDATIONS_BY_TYPE[objectType] || RECOMMENDATIONS_BY_TYPE.sentence;
  const byId = Object.fromEntries(ACTION_CATALOG.map((a) => [a.id, a]));
  const ordered = ids.map((id) => byId[id]).filter(Boolean);
  return {
    top3: ordered.slice(0, 3),
    all: ordered,
    disabledReason: null,
  };
}

/**
 * Related capability search (Section 2.2: searching "French" surfaces translation, layout, dictionary, pronunciation).
 */
export function searchCapabilities(query) {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return ACTION_CATALOG;
  return ACTION_CATALOG.filter((action) => {
    const haystack = [action.label, action.category, ...(action.keywords || [])].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}
