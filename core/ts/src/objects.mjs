/**
 * Septante v1 Object Engine — First-class object classification & entity extraction (Section 19.4 & 4.3)
 */

const URL_RE = /^(https?:\/\/[^\s]+|www\.[^\s]+\.[^\s]+)$/i;
const EMAIL_TEXT_RE = /\b(subject:|dear\s+|regards,|sincerely,|hi\s+\w+,|best,\s*$)/i;
const CONTACT_RE = /^[^<>\n]+<[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}>$/;
const MESSAGE_RE = /^(\[\d{1,2}:\d{2}\]|\w+:\s+.+\n\w+:\s+)/m;
const MONEY_RE = /^([$€£¥₦]\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:USD|EUR|GBP|CAD|NGN|XAF|XOF))$/i;
const NUMBER_RE = /^-?\d[\d,]*(?:\.\d+)?$/;
const EQUATION_RE = /^[\d\s+\-*/^().xXyY=]+$/i;
const DATE_RE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4})$/i;
const TIME_RE = /^(\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)$/i;
const CODE_RE = /(function\s+\w+|const\s+\w+\s*=|let\s+\w+\s*=|def\s+\w+\(|class\s+\w+|=>|\{\s*\n|\bimport\s+.*\bfrom\b)/;
const TABLE_RE = /(\|.+\|.*\n\|[-:\s|]+\|)|(^[^\n,\t]+,[^\n,\t]+\n[^\n,\t]+,[^\n,\t]+)/m;
const ADDRESS_RE = /\b\d{1,5}\s+[A-Za-z0-9.\s]+\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Ln|Lane|Dr|Drive|Way|Ct|Court)\b/i;

export function extractEntities(rawText) {
  const s = rawText ?? '';
  const urls = s.match(/https?:\/\/[^\s]+/gi) || [];
  const emails = s.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || [];
  const dates = s.match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g) || [];
  const amounts = s.match(/[$€£¥₦]\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:USD|EUR|GBP|CAD|NGN|XAF|XOF|%)\b/gi) || [];
  const names = [...new Set((s.match(/\b[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?\b/g) || []).filter((w) => !/^(Hey|Hello|The|Also|Please|Dear|Thanks|Subject)$/.test(w)))];
  return { urls, emails, dates, amounts, names };
}

export function classifyTextObject(rawText) {
  const text = (rawText ?? '').trim();
  if (!text) return { type: 'empty', confidence: 1.0, metadata: {} };
  if (URL_RE.test(text)) return { type: 'url', confidence: 0.96, metadata: { hasTrackingParams: /[?&](utm_|fbclid|gclid)=/i.test(text) } };
  if (CONTACT_RE.test(text)) return { type: 'contact', confidence: 0.93, metadata: {} };
  if (MONEY_RE.test(text)) return { type: 'money', confidence: 0.94, metadata: {} };
  if (TIME_RE.test(text)) return { type: 'time', confidence: 0.92, metadata: {} };
  if (DATE_RE.test(text)) return { type: 'date', confidence: 0.9, metadata: {} };
  if (NUMBER_RE.test(text)) return { type: 'number', confidence: 0.95, metadata: {} };
  if (EQUATION_RE.test(text) && /[+\-*/^=]/.test(text) && /\d/.test(text)) return { type: 'equation', confidence: 0.9, metadata: { hasEquals: text.includes('=') } };
  if (TABLE_RE.test(text)) return { type: 'table', confidence: 0.88, metadata: {} };
  if (CODE_RE.test(text)) return { type: 'code', confidence: 0.88, metadata: {} };
  if (ADDRESS_RE.test(text) && text.length < 180) return { type: 'address', confidence: 0.82, metadata: {} };
  if (EMAIL_TEXT_RE.test(text) && text.length > 25) return { type: 'email', confidence: 0.84, metadata: {} };
  if (MESSAGE_RE.test(text)) return { type: 'message', confidence: 0.84, metadata: {} };

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 1) return { type: 'word', confidence: 0.98, metadata: { wordCount: 1 } };
  if (words.length <= 28 && !text.includes('\n')) return { type: 'sentence', confidence: 0.9, metadata: { wordCount: words.length } };
  return { type: 'paragraph', confidence: 0.92, metadata: { wordCount: words.length } };
}
