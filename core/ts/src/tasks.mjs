/**
 * OmniType local task extraction and organization.
 *
 * This module deliberately extracts only facts present in the supplied text.
 * It never invents owners, due dates, priorities, or provider integrations.
 */

const ACTION_RE = /\b(todo|to-do|action item|action|please|need to|must|will|should|send|review|schedule|prepare|follow up|follow-up|complete|finish|call|email|draft|book|buy|submit|update|check|confirm|create|ship|fix|share)\b/i;
const OWNER_PREFIX_RE = /^([^:–—-]{1,60})\s*[:–—-]\s+/;
const OWNER_WORD_RE = /^(?:assigned to|owner)\s+([A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3})\s*[:,-]?\s*/i;
const DATE_RE = /\b(20\d{2}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]20\d{2}|today|tomorrow|next week|next monday|next tuesday|next wednesday|next thursday|next friday|next saturday|next sunday)\b/i;
const STATUS_RE = /^(?:\[\s*(x|✓)\s*\]|(?:done|completed|complete)\b)\s*/i;

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function parseDueDate(value, referenceDate = new Date()) {
  const raw = value?.trim().toLowerCase();
  if (!raw) return null;
  if (raw === 'today') return isoDate(new Date(referenceDate));
  const base = new Date(referenceDate);
  if (raw === 'tomorrow') {
    base.setDate(base.getDate() + 1);
    return isoDate(base);
  }
  if (raw === 'next week') {
    base.setDate(base.getDate() + 7);
    return isoDate(base);
  }
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const weekday = raw.match(/^next (sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/)?.[1];
  if (weekday) {
    const target = weekdays.indexOf(weekday);
    const delta = ((target - base.getDay() + 7) % 7) || 7;
    base.setDate(base.getDate() + delta);
    return isoDate(base);
  }
  if (/^20\d{2}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = new Date(`${raw}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? null : raw;
  }
  const slash = raw.match(/^(\d{1,2})[/.](\d{1,2})[/.](20\d{2})$/);
  if (slash) {
    const [, month, day, year] = slash;
    const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    return parsed.getUTCFullYear() === Number(year) && parsed.getUTCMonth() === Number(month) - 1 && parsed.getUTCDate() === Number(day)
      ? isoDate(parsed) : null;
  }
  return null;
}

function cleanAction(line, owner, dueDate, status) {
  let action = line.trim();
  action = action.replace(STATUS_RE, '');
  action = action.replace(/^(?:[-*•]|\d+[.)])\s+/, '');
  if (owner) action = action.replace(OWNER_WORD_RE, '').replace(OWNER_PREFIX_RE, '');
  action = action.replace(/^(?:todo|to-do|action item|action)\s*[:,-]?\s*/i, '');
  if (dueDate) action = action.replace(/\b(?:by|on|due)\s+(?=20\d{2}|\d{1,2}[/.]\d{1,2}[/.]20\d{2}|today|tomorrow|next\b)/i, '').replace(DATE_RE, '').replace(/\s{2,}/g, ' ');
  return action.replace(/^[,;:\-–—\s]+|[,;\-–—\s]+$/g, '').trim() || line.trim();
}

function extractOwner(line) {
  const normalized = line.replace(STATUS_RE, '').replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim();
  const wordMatch = normalized.match(OWNER_WORD_RE);
  if (wordMatch) return wordMatch[1].trim();
  const prefix = normalized.match(OWNER_PREFIX_RE)?.[1]?.trim();
  if (!prefix || /^(todo|action|note|decision|date|due)$/i.test(prefix)) return null;
  // A prefix is an owner only when it resembles a person or team label.
  return /^[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3}$/.test(prefix) ? prefix : null;
}

export function extractTasks(text, { referenceDate = new Date(), source = 'text' } = {}) {
  const lines = String(text ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.filter((line) => ACTION_RE.test(line) || STATUS_RE.test(line)).map((line, index) => {
    const status = STATUS_RE.test(line) ? 'completed' : 'open';
    const dueMatch = line.match(DATE_RE)?.[1] || null;
    const dueDate = parseDueDate(dueMatch, referenceDate);
    const owner = extractOwner(line);
    return {
      task_id: `task_${index + 1}`,
      action: cleanAction(line, owner, dueDate, status),
      owner,
      due_date: dueDate,
      status,
      source,
      priority: null,
      raw_text: line,
    };
  });
}

export function tasksToChecklist(tasks = []) {
  return tasks.map((task) => {
    const marker = task.status === 'completed' ? 'x' : ' ';
    const owner = task.owner ? ` — ${task.owner}` : '';
    const due = task.due_date ? ` (due ${task.due_date})` : '';
    return `- [${marker}] ${task.action}${owner}${due}`;
  }).join('\n');
}

export class LocalTaskStore {
  constructor() {
    this.tasks = [];
  }

  add(tasks = []) {
    const incoming = Array.isArray(tasks) ? tasks : [tasks];
    const now = new Date().toISOString();
    const added = incoming.filter((task) => task?.action?.trim()).map((task, index) => ({
      task_id: task.task_id || `task_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
      action: task.action.trim(),
      owner: task.owner || null,
      due_date: task.due_date || null,
      status: task.status === 'completed' ? 'completed' : 'open',
      priority: task.priority || null,
      source: task.source || 'local',
      raw_text: task.raw_text || task.action,
      created_at: now,
      updated_at: now,
    }));
    this.tasks.unshift(...added);
    return added;
  }

  update(taskId, patch = {}) {
    const task = this.tasks.find((item) => item.task_id === taskId);
    if (!task) return null;
    if (patch.status && !['open', 'completed', 'canceled'].includes(patch.status)) throw new Error('Unsupported task status.');
    for (const key of ['action', 'owner', 'due_date', 'status', 'priority']) {
      if (patch[key] !== undefined) task[key] = patch[key];
    }
    task.updated_at = new Date().toISOString();
    return task;
  }

  search(query = '') {
    const q = query.trim().toLowerCase();
    return q ? this.tasks.filter((task) => [task.action, task.owner, task.due_date, task.status].some((value) => String(value || '').toLowerCase().includes(q))) : [...this.tasks];
  }

  toChecklist(query = '') {
    return tasksToChecklist(this.search(query));
  }
}

