/**
 * OmniType Diff, Protected Spans & Exact Undo/Redo Transaction Engine (Section 2.7, 4.6, 33.4)
 */

const URL_PATTERN = /https?:\/\/[^\s]+/gi;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const MONEY_NUMBER_PATTERN = /[$€£¥]\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?%?\b/g;
const ISO_DATE_PATTERN = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g;

export function extractProtectedSpans(text) {
  const spans = new Set();
  for (const re of [URL_PATTERN, EMAIL_PATTERN, ISO_DATE_PATTERN, MONEY_NUMBER_PATTERN]) {
    const matches = (text ?? '').match(re) || [];
    for (const m of matches) spans.add(m.trim());
  }
  return Array.from(spans);
}

export function verifyProtectedSpans(beforeText, afterText) {
  const required = extractProtectedSpans(beforeText);
  const missing = required.filter((span) => !(afterText ?? '').includes(span));
  return {
    protectedSpans: required,
    missingSpans: missing,
    warnings: missing.map((span) => `Protected value "${span}" was modified or removed.`),
  };
}

export function computeWordDiff(beforeText, afterText) {
  const a = (beforeText ?? '').split(/(\s+)/);
  const b = (afterText ?? '').split(/(\s+)/);
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const diff = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ type: 'equal', value: a[i] });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ type: 'removed', value: a[i] });
      i++;
    } else {
      diff.push({ type: 'added', value: b[j] });
      j++;
    }
  }
  while (i < m) diff.push({ type: 'removed', value: a[i++] });
  while (j < n) diff.push({ type: 'added', value: b[j++] });
  return diff;
}

export class UndoRedoManager {
  constructor() {
    this.undoStack = [];
    this.redoStack = [];
  }

  record({ operationType, source = 'omni_action', beforeText, afterText, hostSessionId = 'default' }) {
    const check = verifyProtectedSpans(beforeText, afterText);
    const tx = {
      operation_id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      host_session_id: hostSessionId,
      operation_type: operationType,
      source,
      before_text: beforeText,
      after_text: afterText,
      protected_spans: check.protectedSpans,
      protected_warnings: check.warnings,
      created_at: new Date().toISOString(),
      commit_status: 'committed',
    };
    this.undoStack.push(tx);
    this.redoStack = [];
    return tx;
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  undo() {
    const tx = this.undoStack.pop();
    if (!tx) return null;
    tx.commit_status = 'undone';
    this.redoStack.push(tx);
    return { transaction: tx, restoredText: tx.before_text };
  }

  redo() {
    const tx = this.redoStack.pop();
    if (!tx) return null;
    tx.commit_status = 'redone';
    this.undoStack.push(tx);
    return { transaction: tx, appliedText: tx.after_text };
  }

  getHistory() {
    return [...this.undoStack];
  }
}
