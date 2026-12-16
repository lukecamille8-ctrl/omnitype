import { getFieldPolicy } from '/core/ts/src/context.mjs';
import { classifyTextObject, extractEntities } from '/core/ts/src/objects.mjs';
import { recommendActions } from '/core/ts/src/actions.mjs';
import { evaluateExpression, solveLinearEquation, solveQuadraticEquation, computeStatistics, samplePlotPoints, convertUnit, convertCurrencyOffline } from '/core/ts/src/math.mjs';
import { computeWordDiff, verifyProtectedSpans, UndoRedoManager } from '/core/ts/src/diff_undo.mjs';
import { DiscussionBook } from '/core/ts/src/discussion_book.mjs';
import { ClipboardVault } from '/core/ts/src/clipboard_vault.mjs';
import { TranslationComposer, autoDetectLanguage } from '/core/ts/src/translate.mjs';
import { exportClips } from '/core/ts/src/exporters.mjs';
import { TypingEngine } from '/core/ts/src/typing_engine.mjs';
import { PrivacyDashboardState } from '/core/ts/src/privacy.mjs';
import { lookupDictionary, applyStyleProfile, runLocalTransform, runCustomInstruction } from '/core/ts/src/transform.mjs';
import { SnippetManager } from '/core/ts/src/snippets.mjs';
import { NotesAndStudyStore } from '/core/ts/src/notes_study.mjs';
import { calculateLoan, splitBill, calculateMargin, dateDifferenceDays } from '/core/ts/src/utilities.mjs';
import { CAPABILITIES_CATALOG, searchAllCapabilities, getCapabilityCategories } from '/core/ts/src/capabilities_catalog.mjs';
import { convertCase, countTextStats, deduplicateLines, cleanWhitespace, maskSensitivePII } from '/core/ts/src/extra_tools.mjs';
import { executeSkill } from '/core/ts/src/skills.mjs';
import { createRecoveryBackup, generateRecoveryKey, encryptSyncSnapshot, decryptSyncSnapshot, mergeSyncSnapshots, restoreRecoveryKeyFromBackup, uploadEncryptedSnapshot, downloadEncryptedSnapshot, deleteEncryptedSnapshot } from '/core/ts/src/e2ee_sync.mjs';
import { ModelRegistry, FeedbackManager, formatMeetingMinutes, buildPackingList, lookupChord } from '/core/ts/src/governance.mjs';
import { extractTasks, tasksToChecklist, LocalTaskStore } from '/core/ts/src/tasks.mjs';
import { searchKnowledge } from '/core/ts/src/knowledge_search.mjs';

const hostInput = document.getElementById('hostInput');
const fieldTypeSelect = document.getElementById('fieldTypeSelect');
const autocorrectModeSelect = document.getElementById('autocorrectModeSelect');
const hapticsSelect = document.getElementById('hapticsSelect');
const layoutModeSelect = document.getElementById('layoutModeSelect');
const keyboardContainer = document.getElementById('keyboardContainer');
const policyBadge = document.getElementById('policyBadge');
const resultWindow = document.getElementById('resultWindow');
const windowHandle = document.getElementById('windowHandle');
const rwTopbar = document.getElementById('rwTopbar');
const minimizedBar = document.getElementById('minimizedBar');
const rwTitle = document.getElementById('rwTitle');
const rwPrivacyLabel = document.getElementById('rwPrivacyLabel');
const discCounter = document.getElementById('discCounter');
const rwCanvas = document.getElementById('rwCanvas');
const followupInput = document.getElementById('followupInput');
const suggestionChips = document.getElementById('suggestionChips');
const keyboardKeys = document.getElementById('keyboardKeys');
const autocorrectNotice = document.getElementById('autocorrectNotice');
const toolbar1 = document.getElementById('toolbar1');
const toolbar2 = document.getElementById('toolbar2');
const toggleTb1Btn = document.getElementById('toggleTb1Btn');
const toggleTb2Btn = document.getElementById('toggleTb2Btn');

const book = new DiscussionBook();
const vault = new ClipboardVault({ defaultRetention: '30d' });
const undoMgr = new UndoRedoManager();
const typing = new TypingEngine({ mode: 'balanced' });
const translator = new TranslationComposer({ sourceLang: 'en', targetLang: 'fr', mode: 'composer' });
const privacyState = new PrivacyDashboardState();
const snippets = new SnippetManager();
const notesStore = new NotesAndStudyStore();
const modelRegistry = new ModelRegistry();
const feedbackMgr = new FeedbackManager();
const taskStore = new LocalTaskStore();

let styleProfile = { regionalSpelling: 'us', avoidedWords: ['basically', 'literally'], formality: 'professional' };
let customSkills = [];
let shiftState = 0; // 0 = off, 1 = single, 2 = caps lock
let lastShiftTap = 0;
let lastSpaceTap = 0;
let currentWordBuffer = '';
let lastAutocorrect = null;
let tb1Collapsed = false;
let tb2Collapsed = false;
let voiceTimer = null;
let voiceSeconds = 0;
let voicePaused = false;
let voiceCommandMode = false;
let syncRecoveryKey = '';
let pendingSyncMerge = null;
let syncConfig = null;
let syncScheduleTimer = null;

function uiIcon(name, extraClass = '') {
  return `<svg class="ui-icon ${extraClass}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
}

vault.saveClip({
  content: 'OmniType keeps ordinary typing 100% offline and protects passwords automatically.',
  title: 'OmniType Privacy Guarantee',
  isPinned: true,
  collection: 'Notes',
  tags: ['privacy', 'omnitype'],
});
notesStore.createFlashcard({ front: 'ephemeral', back: 'Lasting for a very short time', language: 'en' });
notesStore.createFlashcard({ front: 'septante', back: 'Seventy (Belgian/Swiss French)', language: 'fr' });

let audioCtx = null;
function triggerHaptic(kind = 'tap', el = null) {
  const level = hapticsSelect?.value || 'medium';
  if (level === 'off') return;
  const durations = {
    light: { tap: 6, ai: [10, 20, 12], long: 14 },
    medium: { tap: 14, ai: [14, 24, 18], long: 26 },
    strong: { tap: 26, ai: [22, 28, 28], long: 40 },
  };
  const pat = durations[level]?.[kind] ?? 12;
  if (navigator.vibrate) navigator.vibrate(pat);
  if (el) {
    el.classList.add('haptic-pulse');
    setTimeout(() => el.classList.remove('haptic-pulse'), 90);
  }
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = kind === 'ai' ? 520 : kind === 'long' ? 280 : 380;
    gain.gain.value = level === 'light' ? 0.015 : level === 'strong' ? 0.045 : 0.025;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.018);
  } catch { /* audio blocked until user gesture */ }
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getPolicy() {
  return getFieldPolicy(fieldTypeSelect.value);
}

function updatePolicyUI() {
  const policy = getPolicy();
  if (policy.restrictedMode) {
    policyBadge.textContent = 'Restricted: Password Mode';
    policyBadge.className = 'badge badge-warn';
    rwPrivacyLabel.textContent = 'Restricted';
  } else {
    policyBadge.textContent = `Local-First (${policy.fieldType})`;
    policyBadge.className = 'badge badge-ok';
    rwPrivacyLabel.textContent = privacyState.mode === 'private' ? 'Private' : 'Local';
  }
  renderKeyboard();
  renderSuggestions();
}

function renderWindowChrome() {
  const active = book.getActive();
  resultWindow.className = `result-window state-${active.window_state}`;
  minimizedBar.classList.toggle('hidden', active.window_state !== 'minimized' && active.window_state !== 'closed');
  rwTitle.textContent = active.title === 'Welcome to OmniType' ? 'Welcome to OmniType' : active.title;
  discCounter.textContent = `${book.activeIndex + 1} / ${book.discussions.length}`;
}

function renderWelcome() {
  renderWindowChrome();
  const active = book.getActive();
  if (active.messages.length > 0) {
    rwCanvas.innerHTML = active.messages.map((m) => `
      <div class="card">
        <div style="font-size:11px;color:var(--muted)">${m.role.toUpperCase()} • ${m.privacy_label}</div>
        <div style="white-space:pre-wrap;margin-top:4px">${escapeHtml(m.content)}</div>
      </div>
    `).join('');
    rwCanvas.scrollTop = active.scroll_position || 0;
    return;
  }
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Omni AI Workspace</strong> — Centered in Toolbar 2 (slot 4 of 7). Both Toolbar 1 &amp; Toolbar 2 collapse independently.
      <div class="row-actions">
        <button class="btn-small icon-label" id="qSelect">${uiIcon('sparkles')} Select</button>
        <button class="btn-small icon-label" id="qSnip">${uiIcon('zap')} Snippets</button>
        <button class="btn-small icon-label" id="qDict">${uiIcon('book-open')} Dictionary</button>
        <button class="btn-small icon-label" id="qDraw">${uiIcon('pen')} Draw/Sign</button>
        <button class="btn-small icon-label" id="qMusic">${uiIcon('music')} Chords</button>
        <button class="btn-small icon-label" id="qNotes">${uiIcon('note')} Notes/Cards</button>
        <button class="btn-small icon-label" id="qWork">${uiIcon('briefcase')} Work/Travel</button>
        <button class="btn-small icon-label" id="qSkills">${uiIcon('puzzle')} Skills</button>
        <button class="btn-small icon-label" id="qStyle">${uiIcon('pen')} Style</button>
        <button class="btn-small icon-label" id="qFeedback">${uiIcon('message')} Feedback</button>
      </div>
    </div>
  `;
  document.getElementById('qSelect')?.addEventListener('click', openSelectTool);
  document.getElementById('qSnip')?.addEventListener('click', openSnippetsTool);
  document.getElementById('qDict')?.addEventListener('click', openDictionaryTool);
  document.getElementById('qDraw')?.addEventListener('click', openDrawingTool);
  document.getElementById('qMusic')?.addEventListener('click', openMusicTool);
  document.getElementById('qNotes')?.addEventListener('click', openNotesTool);
  document.getElementById('qWork')?.addEventListener('click', openWorkTravelTool);
  document.getElementById('qSkills')?.addEventListener('click', openSkillsBuilder);
  document.getElementById('qStyle')?.addEventListener('click', openStyleProfileTool);
  document.getElementById('qFeedback')?.addEventListener('click', openFeedbackTool);
}

function getSelectedOrAllText() {
  const start = hostInput.selectionStart;
  const end = hostInput.selectionEnd;
  if (start !== end) return { text: hostInput.value.slice(start, end), isSelection: true, start, end };
  return { text: hostInput.value, isSelection: false, start: 0, end: hostInput.value.length };
}

function applyTextToHost(newText, operationType, selectionInfo) {
  const beforeFull = hostInput.value;
  const afterFull = selectionInfo?.isSelection
    ? beforeFull.slice(0, selectionInfo.start) + newText + beforeFull.slice(selectionInfo.end)
    : newText;
  undoMgr.record({ operationType, beforeText: beforeFull, afterText: afterFull });
  hostInput.value = afterFull;
}

function insertAtCursor(text) {
  const start = hostInput.selectionStart;
  const end = hostInput.selectionEnd;
  const before = hostInput.value;
  const after = before.slice(0, start) + text + before.slice(end);
  undoMgr.record({ operationType: 'INSERT', beforeText: before, afterText: after });
  hostInput.value = after;
  hostInput.selectionStart = hostInput.selectionEnd = start + text.length;
}

function openSelectTool() {
  const policy = getPolicy();
  book.setWindowState('expanded');
  renderWindowChrome();
  if (policy.restrictedMode) {
    rwCanvas.innerHTML = `<div class="card">${escapeHtml(policy.reason)}</div>`;
    return;
  }
  const sel = getSelectedOrAllText();
  const obj = classifyTextObject(sel.text);
  const recs = recommendActions(obj.type, policy);
  const entities = extractEntities(sel.text);

  rwCanvas.innerHTML = `
    <div class="card">
      <div><strong>Object:</strong> <code>${obj.type}</code> • <strong>Entities:</strong> Dates(${entities.dates.length}) Amounts(${entities.amounts.length}) URLs(${entities.urls.length})</div>
      <div class="row-actions">
        ${recs.all.map((a) => `<button class="btn-small action-run" data-action="${a.id}">${a.label}</button>`).join('')}
        <button class="btn-small action-run" data-action="SIMPLIFY">Simplify</button>
        <button class="btn-small action-run" data-action="EXTRACT_ENTITIES">Extract Facts</button>
      </div>
      <div class="row-actions">
        <input id="customInstInput" type="text" placeholder="Ask Omni AI (e.g. proofread, shorten, translate to French)..." style="flex:1" />
        <button id="customInstRun" class="btn-primary btn-small">Apply</button>
      </div>
      <div id="transformPreview" style="margin-top:8px"></div>
    </div>
  `;
  const showPreview = (outText, note, opType) => {
    const styled = applyStyleProfile(outText, styleProfile);
    const diff = computeWordDiff(sel.text, styled);
    const check = verifyProtectedSpans(sel.text, styled);
    const diffHtml = diff.map((d) => {
      if (d.type === 'added') return `<span class="diff-added">${escapeHtml(d.value)}</span>`;
      if (d.type === 'removed') return `<span class="diff-removed">${escapeHtml(d.value)}</span>`;
      return escapeHtml(d.value);
    }).join('');
    document.getElementById('transformPreview').innerHTML = `
      <div style="font-size:12px;color:var(--muted)">${escapeHtml(note)}</div>
      <div style="margin:6px 0;padding:8px;background:var(--surface-2);border-radius:6px">${diffHtml}</div>
      ${check.warnings.length ? `<div class="badge badge-warn">${escapeHtml(check.warnings.join(' '))}</div>` : ''}
      <div class="row-actions">
        <button class="btn-primary btn-small" id="applyReplaceBtn">Replace</button>
        <button class="btn-small" id="copyResultBtn">Copy</button>
        <button class="btn-small" id="saveTransClipBtn">Save Clip</button>
      </div>
    `;
    document.getElementById('applyReplaceBtn')?.addEventListener('click', () => applyTextToHost(styled, opType, sel));
    document.getElementById('copyResultBtn')?.addEventListener('click', () => navigator.clipboard?.writeText(styled));
    document.getElementById('saveTransClipBtn')?.addEventListener('click', () => vault.saveClip({ content: styled }));
  };

  rwCanvas.querySelectorAll('.action-run').forEach((btn) => {
    btn.addEventListener('click', () => {
      const actionId = btn.dataset.action;
      if (actionId === 'SAVE_CLIP') {
        vault.saveClip({ content: sel.text, sourceCaptureMethod: 'manual' });
        document.getElementById('transformPreview').innerHTML = `<div class="badge badge-ok">Saved to Clipboard Vault!</div>`;
        return;
      }
      const res = runLocalTransform(actionId, sel.text, { sourceLang: translator.sourceLang, targetLang: translator.targetLang });
      showPreview(res.text, res.note, actionId);
    });
  });
  document.getElementById('customInstRun')?.addEventListener('click', () => {
    const inst = document.getElementById('customInstInput').value;
    const res = runCustomInstruction(inst, sel.text, { sourceLang: translator.sourceLang });
    showPreview(res.text, res.note, 'CUSTOM_INSTRUCTION');
  });
}

function openCalculatorTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Math, Algebra, SVG Plotter, Stats, Units, Currency &amp; Finance</strong>
      <div class="row-actions">
        <input id="calcExprInput" type="text" value="x^2 - 5x + 6 = 0" style="flex:1" />
        <button id="calcRunBtn" class="btn-primary btn-small">Solve</button>
        <button id="plotBtn" class="btn-small">Plot SVG</button>
        <button id="statsBtn" class="btn-small">Stats</button>
      </div>
      <div class="row-actions">
        <input id="unitVal" type="number" value="100" style="width:70px" />
        <input id="unitFrom" type="text" value="c" style="width:48px" />
        <span>→</span>
        <input id="unitTo" type="text" value="f" style="width:48px" />
        <button id="unitRunBtn" class="btn-small">Convert Unit</button>
        <button id="fxRunBtn" class="btn-small">100 USD→EUR</button>
        <button id="finLoanBtn" class="btn-small">Loan Est.</button>
        <button id="finDateBtn" class="btn-small">Date Diff</button>
      </div>
      <div id="calcOutput" style="margin-top:8px"></div>
    </div>
  `;
  const out = document.getElementById('calcOutput');
  const runCalc = () => {
    const expr = document.getElementById('calcExprInput').value;
    try {
      let res;
      if (expr.includes('x^2') && expr.includes('=')) res = solveQuadraticEquation(expr);
      else if (expr.includes('=')) res = solveLinearEquation(expr);
      else res = evaluateExpression(expr);
      const val = res.roots ? `x = ${res.roots.join(', ')}` : res.solution !== undefined ? `x = ${res.solution}` : String(res.value);
      out.innerHTML = `<div><strong>${escapeHtml(val)}</strong></div><div style="font-size:12px;color:var(--muted)">${res.steps.map(escapeHtml).join(' | ')}</div>
      <div class="row-actions"><button class="btn-small" id="insertCalcBtn">Insert</button></div>`;
      document.getElementById('insertCalcBtn')?.addEventListener('click', () => insertAtCursor(val));
    } catch (e) {
      out.innerHTML = `<span class="badge badge-warn">${escapeHtml(e.message)}</span>`;
    }
  };
  document.getElementById('calcRunBtn')?.addEventListener('click', runCalc);
  document.getElementById('plotBtn')?.addEventListener('click', () => {
    const pts = samplePlotPoints(document.getElementById('calcExprInput').value.split('=')[0] || 'x^2', -5, 5, 41);
    if (!pts.length) { out.innerHTML = 'No plottable points.'; return; }
    const ys = pts.map((p) => p.y);
    const minY = Math.min(...ys), maxY = Math.max(...ys) || 1;
    const svgPts = pts.map((p, i) => `${(i / (pts.length - 1)) * 280},${90 - ((p.y - minY) / (maxY - minY || 1)) * 80}`).join(' ');
    out.innerHTML = `<svg width="280" height="95" style="background:var(--surface-2);border-radius:8px"><polyline fill="none" stroke="#3b82f6" stroke-width="2" points="${svgPts}"/></svg>`;
  });
  document.getElementById('statsBtn')?.addEventListener('click', () => {
    const s = computeStatistics([2, 4, 4, 4, 5, 5, 7, 9]);
    out.innerHTML = `Sample [2,4,4,4,5,5,7,9] → Mean: <strong>${s.mean}</strong>, Median: <strong>${s.median}</strong>, StdDev: <strong>${s.stdDev}</strong>`;
  });
  document.getElementById('unitRunBtn')?.addEventListener('click', () => {
    try {
      const r = convertUnit(Number(document.getElementById('unitVal').value), document.getElementById('unitFrom').value, document.getElementById('unitTo').value);
      out.innerHTML = `<strong>${r.value} ${escapeHtml(r.to)}</strong> (${r.category})`;
    } catch (e) { out.innerHTML = `<span class="badge badge-warn">${escapeHtml(e.message)}</span>`; }
  });
  document.getElementById('fxRunBtn')?.addEventListener('click', () => {
    const r = convertCurrencyOffline(100, 'USD', 'EUR');
    out.innerHTML = `<strong>${r.converted} ${r.to}</strong> <div style="font-size:11px;color:var(--muted)">${escapeHtml(r.source)}</div>`;
  });
  document.getElementById('finLoanBtn')?.addEventListener('click', () => {
    const l = calculateLoan({ principal: 10000, annualRatePercent: 5.5, months: 36 });
    const s = splitBill({ total: 120, tipPercent: 15, people: 4 });
    const m = calculateMargin({ cost: 60, price: 100 });
    out.innerHTML = `Loan ($10k/5.5%/36m): <strong>$${l.monthlyPayment}/mo</strong> | Tip Split: <strong>$${s.perPerson}/ea</strong> | Margin: <strong>${m.marginPercent}%</strong>`;
  });
  document.getElementById('finDateBtn')?.addEventListener('click', () => {
    const d = dateDifferenceDays('2026-12-01', '2026-12-31');
    out.innerHTML = `Days between ${d.from} and ${d.to}: <strong>${d.days} days</strong>`;
  });
  runCalc();
}

function openTranslateTool() {
  const policy = getPolicy();
  book.setWindowState('expanded');
  renderWindowChrome();
  if (policy.restrictedMode) {
    rwCanvas.innerHTML = `<div class="card">${escapeHtml(policy.reason)}</div>`;
    return;
  }
  rwCanvas.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
        <strong>OmniType Translate (${translator.sourceLang.toUpperCase()} ↔ ${translator.targetLang.toUpperCase()})</strong>
        <div>
          <select id="trToneSel" style="padding:2px 6px"><option value="neutral">Neutral</option><option value="formal">Formal</option><option value="informal">Informal</option></select>
          <button id="swapLangBtn" class="btn-small">Swap</button>
          <button id="detectLangBtn" class="btn-small">Auto-Detect</button>
          <button id="packsBtn" class="btn-small">Offline Packs</button>
        </div>
      </div>
      <textarea id="trSource" rows="2" placeholder="Separate source buffer...">${escapeHtml(translator.sourceBuffer || 'Hello, thank you')}</textarea>
      <div id="trTarget" style="padding:8px;background:var(--surface-2);border-radius:6px;margin-top:6px"></div>
      <div id="trMeta" style="font-size:11px;color:var(--muted);margin-top:4px"></div>
      <div class="row-actions">
        <button id="insertTrBtn" class="btn-primary btn-small">Insert Translation</button>
      </div>
    </div>
  `;
  const srcEl = document.getElementById('trSource');
  const tgtEl = document.getElementById('trTarget');
  const metaEl = document.getElementById('trMeta');
  const refresh = () => {
    translator.tone = document.getElementById('trToneSel').value;
    const res = translator.updateSource(srcEl.value);
    tgtEl.dir = res.isRtl ? 'rtl' : 'ltr';
    tgtEl.textContent = res.targetBuffer;
    metaEl.textContent = `Back-translation check: "${res.backTranslation}"${res.transliteration ? ` • Translit: ${res.transliteration}` : ''}`;
  };
  srcEl.addEventListener('input', refresh);
  document.getElementById('trToneSel').addEventListener('change', refresh);
  document.getElementById('swapLangBtn').addEventListener('click', () => { translator.swapLanguages(); openTranslateTool(); });
  document.getElementById('detectLangBtn').addEventListener('click', () => {
    const d = autoDetectLanguage(srcEl.value);
    metaEl.textContent = `Detected source language: ${d.lang.toUpperCase()} (heuristic confidence ${Math.round(d.confidence * 100)}%)`;
  });
  document.getElementById('packsBtn').addEventListener('click', openModelRegistryTool);
  document.getElementById('insertTrBtn').addEventListener('click', () => insertAtCursor(translator.targetBuffer));
  refresh();
}

function openVaultTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  let smartFilter = null;
  let onlyTrashed = false;
  const renderList = (query = '') => {
    const usage = vault.getStorageUsage();
    const smart = vault.getSmartCollections();
    const clipItems = vault.search(query, { smartFilter, onlyTrashed });
    const items = smartFilter || onlyTrashed
      ? clipItems.map((record) => ({ kind: 'clip', id: record.clip_id, title: record.title, content: record.content, record }))
      : searchKnowledge({ query, clips: clipItems, notes: notesStore.notes, discussions: book.discussions, tasks: taskStore.tasks, snippets: snippets.snippets, customSkills });
    document.getElementById('vaultStats').textContent = `Storage: ${usage.usedBytes}B / ${(usage.maxBytes / 1048576).toFixed(0)}MB • Pinned(${smart.pinned}) Links(${smart.links}) Trash(${smart.trash})`;
    const listEl = document.getElementById('vaultList');
    listEl.innerHTML = items.map((item) => {
      const c = item.kind === 'clip' ? (item.record || item) : null;
      if (!c) return `<div class="card" style="margin-top:6px"><div style="display:flex;justify-content:space-between"><strong>${escapeHtml(item.title)}</strong><span class="clip-meta">${escapeHtml(item.provenance || item.kind)} • local</span></div><div style="font-size:13px;margin-top:4px">${escapeHtml(item.snippet || item.content)}</div><div class="row-actions"><button class="btn-small k-insert" data-kind="${escapeHtml(item.kind)}" data-id="${escapeHtml(item.id)}">Insert</button></div></div>`;
      return `<div class="card" style="margin-top:6px"><div style="display:flex;justify-content:space-between"><strong>${escapeHtml(c.title)}</strong><span class="clip-meta">${c.is_pinned ? `${uiIcon('pin')} Pinned` : c.retention_policy} • v${c.versions.length + 1}</span></div><div style="font-size:13px;margin-top:4px">${escapeHtml(c.content)}</div><div class="row-actions">${c.is_trashed ? `<button class="btn-small v-restore" data-id="${c.clip_id}">Restore</button>` : `<button class="btn-small v-insert" data-id="${c.clip_id}">Insert</button><button class="btn-small v-pin" data-id="${c.clip_id}">${c.is_pinned ? 'Unpin' : 'Pin'}</button><button class="btn-small v-trash" data-id="${c.clip_id}">Trash</button><button class="btn-small v-exp" data-fmt="docx" data-id="${c.clip_id}">.docx</button>`}</div></div>`;
    }).join('') || '<div style="color:var(--muted)">No matching local knowledge.</div>';

    listEl.querySelectorAll('.v-insert').forEach((b) => b.addEventListener('click', () => {
      const c = vault.clips.find((x) => x.clip_id === b.dataset.id);
      if (c) insertAtCursor(c.content);
    }));
    listEl.querySelectorAll('.k-insert').forEach((b) => b.addEventListener('click', () => {
      const result = items.find((item) => item.kind === b.dataset.kind && item.id === b.dataset.id);
      if (result?.content) insertAtCursor(result.content);
    }));
    listEl.querySelectorAll('.v-pin').forEach((b) => b.addEventListener('click', () => {
      vault.togglePin(b.dataset.id);
      renderList(document.getElementById('vaultSearch').value);
    }));
    listEl.querySelectorAll('.v-trash').forEach((b) => b.addEventListener('click', () => {
      vault.trashClip(b.dataset.id);
      renderList(document.getElementById('vaultSearch').value);
    }));
    listEl.querySelectorAll('.v-restore').forEach((b) => b.addEventListener('click', () => {
      vault.restoreClip(b.dataset.id);
      renderList(document.getElementById('vaultSearch').value);
    }));
    listEl.querySelectorAll('.v-exp').forEach((b) => b.addEventListener('click', () => {
      const c = vault.clips.find((x) => x.clip_id === b.dataset.id);
      if (c) downloadExport(b.dataset.fmt, c.title, [c]);
    }));
  };

  rwCanvas.innerHTML = `
    <div class="card">
      <div id="vaultStats" style="font-size:11px;color:var(--muted);margin-bottom:6px"></div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <input id="vaultSearch" type="text" placeholder="Search clips, notes, discussions, tasks and Skills..." style="flex:1" />
        <button id="fAll" class="btn-small">All</button>
        <button id="fPin" class="btn-small">Pinned</button>
        <button id="fTrash" class="btn-small">Trash</button>
        <button id="exportAllDocxBtn" class="btn-primary btn-small">Export .docx</button>
        <button id="exportAllMdBtn" class="btn-small">.md</button>
        <button id="exportAllHtmlBtn" class="btn-small">.html</button>
      </div>
      <div id="vaultList"></div>
    </div>
  `;
  document.getElementById('vaultSearch').addEventListener('input', (e) => renderList(e.target.value));
  document.getElementById('fAll').addEventListener('click', () => { smartFilter = null; onlyTrashed = false; renderList(document.getElementById('vaultSearch').value); });
  document.getElementById('fPin').addEventListener('click', () => { smartFilter = 'pinned'; onlyTrashed = false; renderList(document.getElementById('vaultSearch').value); });
  document.getElementById('fTrash').addEventListener('click', () => { smartFilter = null; onlyTrashed = true; renderList(document.getElementById('vaultSearch').value); });
  document.getElementById('exportAllDocxBtn').addEventListener('click', () => downloadExport('docx', 'OmniType_Vault', vault.search(''), { includeToc: true }));
  document.getElementById('exportAllMdBtn').addEventListener('click', () => downloadExport('markdown', 'OmniType_Vault', vault.search('')));
  document.getElementById('exportAllHtmlBtn').addEventListener('click', () => downloadExport('html', 'OmniType_Vault', vault.search('')));
  renderList('');
}

function downloadExport(format, title, clips, opts = {}) {
  const out = exportClips(format, { title, clips, ...opts });
  const blob = new Blob([out.data], { type: out.mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9_-]+/gi, '_')}.${out.ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadJsonFile(filename, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function openVoiceTool() {
  const policy = getPolicy();
  book.setWindowState('expanded');
  renderWindowChrome();
  if (policy.restrictedMode) {
    rwCanvas.innerHTML = `<div class="card">${escapeHtml(policy.reason)}</div>`;
    return;
  }
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>OmniType Voice &amp; Audio</strong>
      <div id="voiceWave" style="height:24px;display:flex;align-items:center;margin:6px 0">
        <span id="voiceStatusText" style="font-size:12px;color:var(--muted)">Idle • Zero audio retained after transcript</span>
      </div>
      <div class="row-actions">
        <button id="vStartBtn" class="btn-primary btn-small icon-label">${uiIcon('mic')} Start</button>
        <button id="vPauseBtn" class="btn-small icon-label">${uiIcon('pause')} Pause</button>
        <button id="vStopBtn" class="btn-small icon-label">${uiIcon('stop')} Stop &amp; Insert</button>
        <button id="vModeBtn" class="btn-small">Mode: ${voiceCommandMode ? 'Commands' : 'Dictation'}</button>
      </div>
    </div>
  `;
  const waveEl = document.getElementById('voiceWave');
  document.getElementById('vStartBtn')?.addEventListener('click', () => {
    clearInterval(voiceTimer);
    voiceSeconds = 0;
    voicePaused = false;
    voiceTimer = setInterval(() => {
      if (voicePaused) return;
      voiceSeconds += 1;
      const bars = Array.from({ length: 12 }, () => `<span class="waveform-bar" style="height:${6 + Math.floor(Math.random() * 16)}px"></span>`).join('');
      waveEl.innerHTML = `${bars} <span style="font-size:12px;margin-left:8px">Recording ${voiceSeconds}s (${voiceCommandMode ? 'Command' : 'Dictation'})</span>`;
    }, 300);
  });
  document.getElementById('vPauseBtn')?.addEventListener('click', (event) => {
    voicePaused = !voicePaused;
    event.currentTarget.innerHTML = `${uiIcon(voicePaused ? 'play' : 'pause')} ${voicePaused ? 'Resume' : 'Pause'}`;
  });
  document.getElementById('vStopBtn')?.addEventListener('click', () => {
    clearInterval(voiceTimer);
    insertAtCursor(voiceCommandMode ? '\n\n' : 'Dictated cleanly with OmniType Voice. ');
    waveEl.innerHTML = '<span style="font-size:12px;color:var(--jade)">Stopped &amp; audio buffer discarded.</span>';
  });
  document.getElementById('vModeBtn')?.addEventListener('click', () => { voiceCommandMode = !voiceCommandMode; openVoiceTool(); });
}

function openDictionaryTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const word = getSelectedOrAllText().text.split(/\s+/)[0] || 'omnitype';
  const d = lookupDictionary(word);
  rwCanvas.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between">
        <div><strong>${escapeHtml(d.word)}</strong> <span style="color:var(--muted)">${escapeHtml(d.pos)} ${escapeHtml(d.ipa || '')} (${escapeHtml(d.syllables)})</span></div>
          <button id="pronounceBtn" class="btn-small icon-label">${uiIcon('volume')} Listen</button>
      </div>
      <p style="margin:6px 0">${escapeHtml(d.def)}</p>
      ${d.etymology ? `<div style="font-size:12px;color:var(--muted)">Etymology: ${escapeHtml(d.etymology)}</div>` : ''}
      ${d.conjugation ? `<div style="font-size:12px">Conjugation: present (${d.conjugation.present}), past (${d.conjugation.past}), future (${d.conjugation.future})</div>` : ''}
      <div class="row-actions">
        <button id="saveCardBtn" class="btn-small">Save as Flashcard</button>
      </div>
    </div>
  `;
  document.getElementById('pronounceBtn')?.addEventListener('click', () => {
    if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(d.word));
  });
  document.getElementById('saveCardBtn')?.addEventListener('click', () => {
    notesStore.createFlashcard({ front: d.word, back: d.def });
    openNotesTool();
  });
}

function openDrawingTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Drawing &amp; Signature Canvas</strong>
      <div style="margin:6px 0"><canvas id="drawCanvas" class="draw-canvas" width="460" height="140"></canvas></div>
      <div class="row-actions">
        <button id="clearCanvasBtn" class="btn-small">Clear</button>
        <button id="exportPngBtn" class="btn-primary btn-small">Export PNG</button>
      </div>
    </div>
  `;
  const canvas = document.getElementById('drawCanvas');
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#0f172a';
  let drawing = false;
  canvas.addEventListener('pointerdown', (e) => { drawing = true; ctx.beginPath(); ctx.moveTo(e.offsetX, e.offsetY); });
  canvas.addEventListener('pointermove', (e) => { if (!drawing) return; ctx.lineTo(e.offsetX, e.offsetY); ctx.stroke(); });
  canvas.addEventListener('pointerup', () => { drawing = false; });
  document.getElementById('clearCanvasBtn').addEventListener('click', () => ctx.clearRect(0, 0, canvas.width, canvas.height));
  document.getElementById('exportPngBtn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'omnitype_signature.png';
    a.click();
  });
}

function openMusicTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Music Chord Lookup &amp; Audio Preview</strong>
      <div class="row-actions">
        ${['C', 'Cm', 'G', 'Am', 'F', 'Dm'].map((ch) => `<button class="btn-small chord-btn" data-ch="${ch}">${ch}</button>`).join('')}
      </div>
      <div id="chordOut" style="margin-top:8px"></div>
    </div>
  `;
  rwCanvas.querySelectorAll('.chord-btn').forEach((b) => b.addEventListener('click', () => {
    const info = lookupChord(b.dataset.ch);
    document.getElementById('chordOut').innerHTML = `<strong>${info.chord}</strong> (${info.quality}) — Notes: <code>${info.notes.join(' - ')}</code>`;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      for (const f of info.freqs) {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.frequency.value = f;
        g.gain.value = 0.04;
        o.connect(g); g.connect(audioCtx.destination);
        o.start(); o.stop(audioCtx.currentTime + 0.35);
      }
    } catch { /* audio blocked */ }
  }));
}

function openSnippetsTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Snippets &amp; Dynamic Variables</strong>
      <div class="row-actions">
        ${snippets.snippets.map((s) => `<button class="btn-small snip-pick" data-sc="${escapeHtml(s.shortcut)}">${escapeHtml(s.shortcut)}</button>`).join('')}
      </div>
      <div id="snipPreview" style="margin-top:8px"></div>
    </div>
  `;
  rwCanvas.querySelectorAll('.snip-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = snippets.renderPreview(btn.dataset.sc, { name: 'Camille', email: 'camille@omnitype.app', amount: '$500', ref: 'INV-42', deadline: '2026-12-31' });
      document.getElementById('snipPreview').innerHTML = `
        <pre style="white-space:pre-wrap;background:var(--surface-2);padding:8px;border-radius:6px">${escapeHtml(res.rendered)}</pre>
        <button id="insertSnipBtn" class="btn-primary btn-small">Insert Snippet</button>
      `;
      document.getElementById('insertSnipBtn')?.addEventListener('click', () => insertAtCursor(res.rendered));
    });
  });
}

function openNotesTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Notes &amp; Spaced-Repetition Flashcards (${notesStore.flashcards.length} cards)</strong>
      <div class="row-actions">
        <input id="quickNoteInput" type="text" placeholder="Save a quick note..." style="flex:1" />
        <button id="addNoteBtn" class="btn-primary btn-small">Save Note</button>
      </div>
      <div style="margin-top:8px">${notesStore.flashcards.map((fc) => `<div class="card" style="margin-top:4px"><strong>${escapeHtml(fc.front)}</strong> → ${escapeHtml(fc.back)} (interval ${fc.intervalDays}d)</div>`).join('')}</div>
    </div>
  `;
  document.getElementById('addNoteBtn')?.addEventListener('click', () => {
    const val = document.getElementById('quickNoteInput').value.trim();
    if (val) { notesStore.addNote({ body: val }); openNotesTool(); }
  });
}

function openWorkTravelTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Work Minutes, Tasks &amp; Travel</strong>
      <div class="row-actions">
        <button id="genMinutesBtn" class="btn-small">Format Host as Meeting Minutes</button>
        <button id="extractTasksBtn" class="btn-primary btn-small">Extract Tasks</button>
        <button id="genPackBtn" class="btn-small">3-Day Packing List</button>
      </div>
      <p style="font-size:12px;color:var(--muted)">Owners and due dates appear only when explicitly present in the text. No deadlines are invented.</p>
      <pre id="wtOut" style="white-space:pre-wrap;margin-top:8px"></pre>
      <div id="taskList" style="margin-top:8px"></div>
    </div>
  `;
  document.getElementById('genMinutesBtn').addEventListener('click', () => {
    document.getElementById('wtOut').textContent = formatMeetingMinutes(hostInput.value);
  });
  document.getElementById('genPackBtn').addEventListener('click', () => {
    document.getElementById('wtOut').textContent = buildPackingList(3, 'mild');
  });
  document.getElementById('extractTasksBtn').addEventListener('click', () => {
    const extracted = extractTasks(hostInput.value, { source: 'host-field' });
    const saved = taskStore.add(extracted);
    document.getElementById('wtOut').textContent = saved.length ? tasksToChecklist(saved) : '- [ ] No explicit action items detected.';
    document.getElementById('taskList').innerHTML = saved.length
      ? `<div class="card"><strong>Saved locally (${taskStore.tasks.length})</strong>${taskStore.search('').slice(0, 12).map((task) => `<label style="display:block;margin-top:6px"><input type="checkbox" data-task-id="${escapeHtml(task.task_id)}" ${task.status === 'completed' ? 'checked' : ''} /> ${escapeHtml(task.action)}${task.owner ? ` — ${escapeHtml(task.owner)}` : ''}${task.due_date ? ` <span style="color:var(--muted)">(due ${escapeHtml(task.due_date)})</span>` : ''}</label>`).join('')}</div>`
      : '';
    document.querySelectorAll('[data-task-id]').forEach((input) => input.addEventListener('change', () => {
      taskStore.update(input.dataset.taskId, { status: input.checked ? 'completed' : 'open' });
    }));
  });
}

function openSkillsBuilder() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Personal Skills Builder</strong>
      <div class="row-actions">
        <input id="skillNameIn" type="text" value="Clean & Translate FR" style="flex:1" />
        <button id="runBuiltSkillBtn" class="btn-primary btn-small">Build &amp; Run on Host</button>
      </div>
      <div id="skillOut" style="margin-top:8px"></div>
    </div>
  `;
  document.getElementById('runBuiltSkillBtn').addEventListener('click', () => {
    const manifest = {
      id: `personal.${Date.now()}`,
      name: document.getElementById('skillNameIn').value,
      version: '1.0.0',
      description: 'Personal chained skill',
      author: 'User',
      license: 'Private',
      input_types: ['sentence'],
      output_type: 'text',
      permissions: ['text.read_selection'],
      local_only: true,
      steps: [{ action: 'PROOFREAD' }, { action: 'TRANSLATE', options: { sourceLang: 'en', targetLang: 'fr' } }],
    };
    customSkills.push(manifest);
    const res = executeSkill(manifest, getSelectedOrAllText().text, ['text.read_selection']);
    document.getElementById('skillOut').textContent = `Output: ${res.output}`;
  });
}

function openStyleProfileTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Local Writing Style Profile</strong>
      <div class="row-actions">
        <label>Spelling: <select id="spRegion"><option value="us">US</option><option value="uk">UK</option></select></label>
        <input id="spAvoid" type="text" value="${escapeHtml(styleProfile.avoidedWords.join(', '))}" style="flex:1" />
        <button id="spSaveBtn" class="btn-primary btn-small">Save Profile</button>
      </div>
    </div>
  `;
  document.getElementById('spRegion').value = styleProfile.regionalSpelling;
  document.getElementById('spSaveBtn').addEventListener('click', () => {
    styleProfile.regionalSpelling = document.getElementById('spRegion').value;
    styleProfile.avoidedWords = document.getElementById('spAvoid').value.split(',').map((s) => s.trim()).filter(Boolean);
    openStyleProfileTool();
  });
}

function openModelRegistryTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Model &amp; Language-Pack Registry</strong>
      ${modelRegistry.models.map((m) => `
        <div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center">
          <div><strong>${escapeHtml(m.model_id)}</strong> v${m.version} (${m.license}) • ${(m.size_bytes / 1e6).toFixed(1)}MB</div>
          <button class="btn-small m-toggle icon-label" data-id="${m.model_id}">${m.status === 'installed' ? `${uiIcon('check')} Installed` : 'Download'}</button>
        </div>
      `).join('')}
    </div>
  `;
  rwCanvas.querySelectorAll('.m-toggle').forEach((b) => b.addEventListener('click', () => {
    const m = modelRegistry.models.find((x) => x.model_id === b.dataset.id);
    if (m.status === 'installed') modelRegistry.removeModel(m.model_id);
    else modelRegistry.installModel(m.model_id, { wifiConnected: true });
    openModelRegistryTool();
  }));
}

function openFeedbackTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>In-App Feedback (Zero Typed Content Attached)</strong>
      <div class="row-actions">
        <input id="fbSummary" type="text" placeholder="Describe feedback or feature request..." style="flex:1" />
        <button id="fbSubmitBtn" class="btn-primary btn-small">Submit</button>
      </div>
      <div style="margin-top:8px">${feedbackMgr.items.map((t) => `<div style="font-size:12px">[${t.status}] ${escapeHtml(t.summary)} (▲ ${t.votes})</div>`).join('')}</div>
    </div>
  `;
  document.getElementById('fbSubmitBtn').addEventListener('click', () => {
    const s = document.getElementById('fbSummary').value.trim();
    if (s) { feedbackMgr.submit({ theme: 'general', summary: s, attachDiagnostics: true, diagnostics: { latencyMs: 12 } }); openFeedbackTool(); }
  });
}

function openDiscussionLibrary() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Discussion Book Library (${book.discussions.length})</strong>
      ${book.discussions.map((d, i) => `
        <div class="card" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center">
          <span>${d.is_pinned ? `${uiIcon('pin')}` : ''}<strong>${escapeHtml(d.title)}</strong> (${d.messages.length} msgs)</span>
          <div class="row-actions" style="margin:0">
            <button class="btn-small d-open" data-idx="${i}">Open</button>
            <button class="btn-small d-pin" data-id="${d.discussion_id}">${d.is_pinned ? 'Unpin' : 'Pin'}</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  rwCanvas.querySelectorAll('.d-open').forEach((b) => b.addEventListener('click', () => {
    book.activeIndex = Number(b.dataset.idx);
    renderWelcome();
  }));
  rwCanvas.querySelectorAll('.d-pin').forEach((b) => b.addEventListener('click', () => {
    book.togglePin(b.dataset.id);
    openDiscussionLibrary();
  }));
}

function openFindReplaceTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Find &amp; Replace in Host Text</strong>
      <div class="row-actions">
        <input id="frFind" type="text" placeholder="Find..." style="flex:1" />
        <input id="frRepl" type="text" placeholder="Replace with..." style="flex:1" />
        <button id="frRunBtn" class="btn-primary btn-small">Replace All</button>
      </div>
    </div>
  `;
  document.getElementById('frRunBtn').addEventListener('click', () => {
    const f = document.getElementById('frFind').value;
    const r = document.getElementById('frRepl').value;
    if (!f) return;
    applyTextToHost(hostInput.value.split(f).join(r), 'FIND_REPLACE', null);
  });
}

function openOperationHistory() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const hist = undoMgr.getHistory();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>OmniType Operation History (${hist.length})</strong>
      ${hist.slice().reverse().map((tx) => `
        <div class="card" style="margin-top:6px;font-size:12px">
          <strong>${escapeHtml(tx.operation_type)}</strong> • ${escapeHtml(tx.created_at)}
          <div>Before: <code>${escapeHtml(tx.before_text.slice(0, 60))}</code></div>
        </div>
      `).join('') || '<div style="color:var(--muted)">No operations recorded yet.</div>'}
    </div>
  `;
}

function openOnboardingTour() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>OmniType Guided Tour</strong>
      <ol style="margin:6px 0;padding-left:18px;font-size:13px">
        <li><strong>Typing First:</strong> Ordinary typing works 100% offline with Correction Lock.</li>
        <li><strong>Dual Collapsible Toolbars:</strong> Toolbar 1 (Undo/Edit) and Toolbar 2 (7 tools, Omni AI in center).</li>
        <li><strong>Discussion Book:</strong> Swipe or use ${uiIcon('chevron-left')} and ${uiIcon('chevron-right')} to navigate horizontally; drag the top handle vertically.</li>
      </ol>
      <button id="wowDemoBtn" class="btn-primary btn-small">Try 1-Click Proofread + Diff Demo</button>
    </div>
  `;
  document.getElementById('wowDemoBtn').addEventListener('click', openSelectTool);
}

function openMoreDrawer() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const cats = getCapabilityCategories();
  rwCanvas.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <strong>OmniType Capabilities Directory (${CAPABILITIES_CATALOG.length} Tools)</strong>
        <select id="capCatSelect">
          <option value="">All Categories (${CAPABILITIES_CATALOG.length})</option>
          ${cats.map((c) => `<option value="${escapeHtml(c.category)}">${escapeHtml(c.category)} (${c.count})</option>`).join('')}
        </select>
      </div>
      <input id="capSearch" type="text" placeholder="Search 226+ features (e.g. French, math, undo, privacy, invoice, RTL)..." style="width:100%" />
      <div id="capResults" style="margin-top:8px;display:flex;flex-direction:column;gap:4px"></div>
    </div>
  `;
  const renderCaps = () => {
    const q = document.getElementById('capSearch').value;
    const cat = document.getElementById('capCatSelect').value || null;
    const items = searchAllCapabilities(q, cat).slice(0, 40);
    document.getElementById('capResults').innerHTML = items.map((c) => `
      <button class="cap-run-item" data-cap-id="${escapeHtml(c.id)}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;background:var(--surface-2);border-radius:6px;font-size:12px;text-align:left;width:100%">
        <span><strong>${escapeHtml(c.name)}</strong> — <span style="color:var(--muted)">${escapeHtml(c.painPointSolved)}</span></span>
        <span class="badge badge-ok">${escapeHtml(c.category)}</span>
      </button>
    `).join('');
    document.querySelectorAll('.cap-run-item').forEach((btn) => btn.addEventListener('click', () => runCapabilityById(btn.dataset.capId)));
  };
  document.getElementById('capSearch').addEventListener('input', renderCaps);
  document.getElementById('capCatSelect').addEventListener('change', renderCaps);
  renderCaps();
}

function runCapabilityById(capId) {
  triggerHaptic('ai');
  const sel = getSelectedOrAllText();
  if (capId.startsWith('tr_')) return openTranslateTool();
  if (capId.startsWith('clip_')) return openVaultTool();
  if (capId.startsWith('math_') || capId.startsWith('fin_') || capId.startsWith('time_')) return openCalculatorTool();
  if (capId.startsWith('voice_')) return openVoiceTool();
  if (capId.startsWith('snip_')) return openSnippetsTool();
  if (capId.startsWith('dict_') || capId.startsWith('learn_')) return openDictionaryTool();
  if (capId.startsWith('work_')) return openWorkTravelTool();
  if (capId.startsWith('priv_')) return openPrivacyDashboard();
  if (capId === 'pain_case_converter') { applyTextToHost(convertCase(sel.text, 'title'), 'CASE_TITLE', sel); return openSelectTool(); }
  if (capId === 'pain_word_char_count') {
    const st = countTextStats(sel.text);
    rwCanvas.innerHTML = `<div class="card"><strong>Word &amp; Character Counter</strong><p>${st.words} words • ${st.chars} chars (${st.charsNoSpaces} no spaces) • ${st.lines} lines • ~${st.readingMinutes} min read</p></div>`;
    return;
  }
  if (capId === 'pain_dedupe_lines') { applyTextToHost(deduplicateLines(sel.text, true), 'DEDUPE_LINES', sel); return openSelectTool(); }
  if (capId === 'pain_strip_whitespace') { applyTextToHost(cleanWhitespace(sel.text), 'CLEAN_WHITESPACE', sel); return openSelectTool(); }
  if (capId === 'priv_redact_pii') { applyTextToHost(maskSensitivePII(sel.text), 'MASK_PII', sel); return openSelectTool(); }
  openSelectTool();
}

function openPrivacyDashboard() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
    <strong>OmniType Privacy &amp; Trust Dashboard</strong>
      <p style="font-size:13px;color:var(--muted)">Mode: <code>${privacyState.mode}</code> • Telemetry Opt-In: <code>${privacyState.telemetryOptIn}</code> • Raw text logging: <strong>NEVER</strong></p>
      <div class="row-actions">
        <button id="togglePrivModeBtn" class="btn-small">Toggle Private Session</button>
        <button id="exportBackupBtn" class="btn-small">Export Settings JSON</button>
        <button id="exportAllDataBtn" class="btn-small">Export All Local Data</button>
        <button id="clearVaultBtn" class="btn-small">Clear Clipboard Vault</button>
        <button id="wipeAllDataBtn" class="btn-small">Wipe All Local Data</button>
      </div>
    </div>
    <div class="card">
      <strong>Encrypted device sync</strong>
      <p style="font-size:13px;color:var(--muted)">Your snapshot is encrypted in this browser with a recovery key before upload. The relay receives ciphertext only. Keep the recovery key somewhere safe; losing it means the remote snapshot cannot be decrypted.</p>
      <label class="field-label">Relay URL <input id="syncEndpointInput" type="url" value="${escapeHtml(syncConfig?.endpoint || 'http://localhost:4180')}" autocomplete="off" /></label>
      <label class="field-label">Account ID <input id="syncAccountInput" type="text" value="${escapeHtml(syncConfig?.accountId || '')}" placeholder="Must match your relay account" autocomplete="off" /></label>
      <label class="field-label">Access token <input id="syncTokenInput" type="password" value="${escapeHtml(syncConfig?.token || '')}" autocomplete="new-password" /></label>
      <label class="field-label">Recovery key (never sent to the relay) <input id="syncKeyInput" type="password" autocomplete="new-password" /></label>
      <label class="field-label">Backup passphrase (12+ characters; never stored) <input id="syncBackupPassphraseInput" type="password" autocomplete="new-password" /></label>
      <div class="row-actions">
        <button id="generateSyncKeyBtn" class="btn-small">Generate recovery key</button>
        <button id="revealSyncKeyBtn" class="btn-small">Show recovery key</button>
        <button id="copySyncKeyBtn" class="btn-small">Copy recovery key</button>
        <button id="exportRecoveryBackupBtn" class="btn-small">Export encrypted key backup</button>
        <button id="importRecoveryBackupBtn" class="btn-small">Import encrypted key backup</button>
        <input id="importRecoveryBackupInput" type="file" accept="application/json,.json" hidden />
        <button id="uploadSyncBtn" class="btn-small">Encrypt &amp; upload snapshot</button>
        <button id="downloadSyncBtn" class="btn-small">Download &amp; restore</button>
        <button id="deleteSyncBtn" class="btn-small">Delete remote snapshot</button>
      </div>
      <label class="sync-schedule-toggle"><input id="syncScheduleEnabled" type="checkbox" ${syncScheduleTimer ? 'checked' : ''} /> Enable scheduled encrypted sync for this browser session</label>
      <label class="field-label">Schedule interval <select id="syncScheduleInterval"><option value="15">Every 15 minutes</option><option value="60">Every hour</option><option value="240">Every 4 hours</option></select></label>
      <p id="syncStatus" role="status" aria-live="polite" style="font-size:12px;color:var(--muted)">Sync is off until you enter a relay, account ID, token, and recovery key.</p>
    </div>
    ${pendingSyncMerge ? `<div class="card">
      <strong>Remote changes need merging</strong>
      <p style="font-size:13px;color:var(--muted)">The remote snapshot changed while this browser was preparing an upload. OmniType can combine records by ID and timestamp, keep a non-empty local draft, and show any same-timestamp conflicts before you upload.</p>
      ${pendingSyncMerge.mergedSnapshot ? `<div class="merge-review">
        <p class="merge-summary">${pendingSyncMerge.conflicts.length ? `${pendingSyncMerge.conflicts.length} same-timestamp conflict(s) will keep the local record.` : 'No same-timestamp conflicts were found.'}</p>
        ${pendingSyncMerge.conflicts.length ? `<ul class="merge-conflicts">${pendingSyncMerge.conflicts.map((conflict) => `<li><code>${escapeHtml(String(conflict.id))}</code> — ${escapeHtml(conflict.type)} — local record kept</li>`).join('')}</ul>` : ''}
        <div class="row-actions"><button id="confirmSyncMergeBtn" class="btn-primary btn-small">Upload merged snapshot</button><button id="cancelSyncMergeBtn" class="btn-small">Cancel merge</button></div>
      </div>` : `<div class="row-actions"><button id="mergeSyncBtn" class="btn-primary btn-small">Review and merge snapshots</button></div>`}
    </div>` : ''}
  `;
  document.getElementById('togglePrivModeBtn').addEventListener('click', () => {
    privacyState.mode = privacyState.mode === 'private' ? 'offline_local' : 'private';
    updatePolicyUI();
    openPrivacyDashboard();
  });
  document.getElementById('exportBackupBtn').addEventListener('click', () => {
    downloadExport('json', 'omnitype_settings_backup', [{ title: 'StyleProfile', content: JSON.stringify(styleProfile), collection: 'Settings', tags: [] }]);
  });
  document.getElementById('exportAllDataBtn').addEventListener('click', () => {
    downloadJsonFile('omnitype-local-data.json', createLocalSyncSnapshot());
    setSyncStatus('All current local data was exported by your request.');
  });
  document.getElementById('clearVaultBtn').addEventListener('click', () => { vault.clearAll(); openPrivacyDashboard(); });
  document.getElementById('wipeAllDataBtn').addEventListener('click', () => {
    if (!window.confirm('Permanently wipe this browser’s OmniType clips, discussions, notes, flashcards, tasks, skills, draft and preferences?')) return;
    vault.clearAll();
    notesStore.notes = [];
    notesStore.flashcards = [];
    taskStore.tasks = [];
    customSkills = [];
    book.discussions = new DiscussionBook().discussions;
    book.activeIndex = 0;
    hostInput.value = '';
    styleProfile = { regionalSpelling: 'us', avoidedWords: [], formality: 'neutral' };
    setSyncStatus('All local OmniType data was wiped from this browser. Remote encrypted data was not changed.');
    openPrivacyDashboard();
  });
  const keyInput = document.getElementById('syncKeyInput');
  keyInput.value = syncRecoveryKey;
  const syncEndpointInput = document.getElementById('syncEndpointInput');
  const syncAccountInput = document.getElementById('syncAccountInput');
  const syncTokenInput = document.getElementById('syncTokenInput');
  const updateSyncConfig = () => {
    syncConfig = { endpoint: syncEndpointInput.value.trim(), accountId: syncAccountInput.value.trim(), token: syncTokenInput.value.trim() };
  };
  [syncEndpointInput, syncAccountInput, syncTokenInput].forEach((input) => input.addEventListener('input', updateSyncConfig));
  keyInput.addEventListener('input', () => { syncRecoveryKey = keyInput.value.trim(); });
  document.getElementById('syncScheduleEnabled').addEventListener('change', configureSyncSchedule);
  document.getElementById('syncScheduleInterval').addEventListener('change', () => {
    const toggle = document.getElementById('syncScheduleEnabled');
    if (toggle.checked) configureSyncSchedule({ currentTarget: toggle });
  });
  document.getElementById('generateSyncKeyBtn').addEventListener('click', () => {
    syncRecoveryKey = generateRecoveryKey();
    keyInput.value = syncRecoveryKey;
    document.getElementById('syncStatus').textContent = 'New recovery key generated. Save it securely before uploading; it is not stored by OmniType.';
  });
  document.getElementById('revealSyncKeyBtn').addEventListener('click', (event) => {
    keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    event.currentTarget.textContent = keyInput.type === 'password' ? 'Show recovery key' : 'Hide recovery key';
  });
  document.getElementById('copySyncKeyBtn').addEventListener('click', async () => {
    try {
      if (!keyInput.value) throw new Error('Generate or enter a recovery key first.');
      await navigator.clipboard.writeText(keyInput.value);
      setSyncStatus('Recovery key copied by your request. Store it somewhere separate from this device.');
    } catch (error) { setSyncStatus(`Could not copy recovery key: ${error.message}`); }
  });
  const backupPassphraseInput = document.getElementById('syncBackupPassphraseInput');
  const backupFileInput = document.getElementById('importRecoveryBackupInput');
  document.getElementById('exportRecoveryBackupBtn').addEventListener('click', async () => {
    try {
      if (!keyInput.value) throw new Error('Generate or enter a recovery key first.');
      const backup = await createRecoveryBackup(keyInput.value.trim(), backupPassphraseInput.value);
      downloadJsonFile('omnitype-recovery-backup.json', backup);
      setSyncStatus('Encrypted recovery backup downloaded. Keep the passphrase separate from this file.');
    } catch (error) { setSyncStatus(`Could not export recovery backup: ${error.message}`); }
  });
  document.getElementById('importRecoveryBackupBtn').addEventListener('click', () => backupFileInput.click());
  backupFileInput.addEventListener('change', async () => {
    const file = backupFileInput.files?.[0];
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      syncRecoveryKey = await restoreRecoveryKeyFromBackup(backup, backupPassphraseInput.value);
      keyInput.value = syncRecoveryKey;
      setSyncStatus('Recovery key restored locally from the encrypted backup. It was not uploaded.');
    } catch (error) { setSyncStatus(`Could not import recovery backup: ${error.message}`); }
    backupFileInput.value = '';
  });
  document.getElementById('uploadSyncBtn').addEventListener('click', uploadCurrentSnapshot);
  document.getElementById('downloadSyncBtn').addEventListener('click', restoreRemoteSnapshot);
  document.getElementById('deleteSyncBtn').addEventListener('click', deleteRemoteSnapshot);
  document.getElementById('mergeSyncBtn')?.addEventListener('click', mergeAndUploadSnapshot);
  document.getElementById('confirmSyncMergeBtn')?.addEventListener('click', confirmSyncMergeUpload);
  document.getElementById('cancelSyncMergeBtn')?.addEventListener('click', () => { pendingSyncMerge = null; openPrivacyDashboard(); setSyncStatus('Merge cancelled. No remote data changed.'); });
}

function readSyncConfig() {
  const endpointInput = document.getElementById('syncEndpointInput');
  const accountInput = document.getElementById('syncAccountInput');
  const tokenInput = document.getElementById('syncTokenInput');
  if (endpointInput && accountInput && tokenInput) syncConfig = { endpoint: endpointInput.value.trim(), accountId: accountInput.value.trim(), token: tokenInput.value.trim() };
  const endpoint = syncConfig?.endpoint || '';
  const accountId = syncConfig?.accountId || '';
  const token = syncConfig?.token || '';
  const keyInput = document.getElementById('syncKeyInput');
  if (keyInput) syncRecoveryKey = keyInput.value.trim();
  if (!endpoint || !accountId || !token || !syncRecoveryKey) throw new Error('Enter the relay URL, account ID, access token, and recovery key first.');
  return { endpoint, accountId, token };
}

function configureSyncSchedule(event) {
  if (syncScheduleTimer) {
    clearInterval(syncScheduleTimer);
    syncScheduleTimer = null;
  }
  if (!event.currentTarget.checked) {
    setSyncStatus('Scheduled encrypted sync is off.');
    return;
  }
  try {
    readSyncConfig();
    const intervalMinutes = Number(document.getElementById('syncScheduleInterval').value);
    syncScheduleTimer = setInterval(() => {
      uploadCurrentSnapshot({ scheduled: true }).catch(() => {});
    }, intervalMinutes * 60 * 1000);
    setSyncStatus(`Scheduled encrypted sync enabled for this browser session: every ${intervalMinutes} minutes.`);
  } catch (error) {
    event.currentTarget.checked = false;
    setSyncStatus(`Scheduled sync is still off: ${error.message}`);
  }
}

function createLocalSyncSnapshot() {
  return {
    format: 'omnitype.user-snapshot',
    version: 1,
    createdAt: new Date().toISOString(),
    hostDraft: hostInput.value,
    clips: vault.clips,
    discussions: book.discussions,
    activeDiscussionIndex: book.activeIndex,
    notes: notesStore.notes,
    flashcards: notesStore.flashcards,
    tasks: taskStore.tasks,
    styleProfile,
    customSkills,
    preferences: {
      fieldType: fieldTypeSelect.value,
      autocorrectMode: autocorrectModeSelect.value,
      haptics: hapticsSelect.value,
      layoutMode: layoutModeSelect.value,
      theme: document.body.classList.contains('theme-light') ? 'theme-light' : 'theme-dark',
    },
  };
}

function setSyncStatus(message) {
  const status = document.getElementById('syncStatus');
  if (status) status.textContent = message;
}

async function uploadCurrentSnapshot({ scheduled = false } = {}) {
  try {
    const config = readSyncConfig();
    const localSnapshot = createLocalSyncSnapshot();
    setSyncStatus('Checking the current encrypted snapshot…');
    const remote = await downloadEncryptedSnapshot(config);
    if (remote.status === 'downloaded') await decryptSyncSnapshot(remote.envelope, syncRecoveryKey, config.accountId);
    const envelope = await encryptSyncSnapshot(localSnapshot, syncRecoveryKey, config.accountId);
    const result = await uploadEncryptedSnapshot({ ...config, envelope, etag: remote.etag });
    if (result.status === 'uploaded') {
      pendingSyncMerge = null;
      setSyncStatus(`${scheduled ? 'Scheduled ' : ''}encrypted snapshot uploaded. The relay did not receive your recovery key.`);
    } else {
      const latest = await downloadEncryptedSnapshot(config);
      const remoteSnapshot = latest.status === 'downloaded' ? await decryptSyncSnapshot(latest.envelope, syncRecoveryKey, config.accountId) : null;
      if (!remoteSnapshot) throw new Error('The remote snapshot disappeared during the conflict. Download it again.');
      pendingSyncMerge = { config, localSnapshot, remoteSnapshot, remoteEtag: latest.etag };
      openPrivacyDashboard();
      setSyncStatus('Remote changes detected. Review the merge before uploading.');
    }
  } catch (error) { setSyncStatus(`Sync failed: ${error.message}`); }
}

async function mergeAndUploadSnapshot() {
  if (!pendingSyncMerge) return;
  try {
    const { config, localSnapshot, remoteSnapshot, remoteEtag } = pendingSyncMerge;
    const result = mergeSyncSnapshots(localSnapshot, remoteSnapshot);
    pendingSyncMerge = { ...pendingSyncMerge, config, remoteEtag, mergedSnapshot: result.snapshot, conflicts: result.conflicts };
    openPrivacyDashboard();
    setSyncStatus('Merge preview ready. Review the conflict list before uploading.');
  } catch (error) { setSyncStatus(`Merge preview failed: ${error.message}`); }
}

async function confirmSyncMergeUpload() {
  if (!pendingSyncMerge?.mergedSnapshot) return;
  try {
    const { config, remoteEtag, mergedSnapshot, conflicts } = pendingSyncMerge;
    const envelope = await encryptSyncSnapshot(mergedSnapshot, syncRecoveryKey, config.accountId);
    const uploaded = await uploadEncryptedSnapshot({ ...config, envelope, etag: remoteEtag });
    if (uploaded.status === 'conflict') {
      setSyncStatus('The remote changed again. Download the latest snapshot and start the merge again.');
      return;
    }
    pendingSyncMerge = null;
    openPrivacyDashboard();
    setSyncStatus(`Merged snapshot uploaded. ${conflicts.length} conflict(s) used the local record.`);
  } catch (error) { setSyncStatus(`Merged upload failed: ${error.message}`); }
}

async function restoreRemoteSnapshot() {
  try {
    const config = readSyncConfig();
    setSyncStatus('Downloading encrypted snapshot…');
    const remote = await downloadEncryptedSnapshot(config);
    if (remote.status === 'empty') { setSyncStatus('There is no snapshot on this account yet.'); return; }
    const snapshot = await decryptSyncSnapshot(remote.envelope, syncRecoveryKey, config.accountId);
    if (snapshot?.format !== 'omnitype.user-snapshot' || snapshot.version !== 1 || !Array.isArray(snapshot.clips) || !Array.isArray(snapshot.discussions) || !Array.isArray(snapshot.notes) || !Array.isArray(snapshot.flashcards) || (snapshot.tasks !== undefined && !Array.isArray(snapshot.tasks))) throw new Error('The decrypted snapshot has an unsupported shape.');
    if (!window.confirm('Replace this browser’s current draft, clips, discussions, notes, and preferences with the decrypted snapshot?')) { setSyncStatus('Restore cancelled. Current browser data was left as-is.'); return; }
    vault.clips = snapshot.clips;
    book.discussions = snapshot.discussions.length ? snapshot.discussions : book.discussions;
    book.activeIndex = Math.min(Math.max(0, snapshot.activeDiscussionIndex || 0), book.discussions.length - 1);
    notesStore.notes = snapshot.notes;
    notesStore.flashcards = snapshot.flashcards;
    taskStore.tasks = Array.isArray(snapshot.tasks) ? snapshot.tasks : [];
    styleProfile = snapshot.styleProfile || styleProfile;
    customSkills = Array.isArray(snapshot.customSkills) ? snapshot.customSkills : customSkills;
    hostInput.value = typeof snapshot.hostDraft === 'string' ? snapshot.hostDraft : '';
    const prefs = snapshot.preferences || {};
    if (prefs.fieldType) fieldTypeSelect.value = prefs.fieldType;
    if (prefs.autocorrectMode) { autocorrectModeSelect.value = prefs.autocorrectMode; typing.mode = prefs.autocorrectMode; }
    if (prefs.haptics) hapticsSelect.value = prefs.haptics;
    if (prefs.layoutMode) layoutModeSelect.value = prefs.layoutMode;
    if (prefs.theme === 'theme-light' || prefs.theme === 'theme-dark') document.body.className = prefs.theme;
    updatePolicyUI(); renderKeyboard(); renderWindowChrome(); renderSuggestions();
    setSyncStatus('Snapshot decrypted and restored after your confirmation.');
  } catch (error) { setSyncStatus(`Restore failed: ${error.message}`); }
}

async function deleteRemoteSnapshot() {
  try {
    const config = readSyncConfig();
    if (!window.confirm('Permanently delete this account’s encrypted remote snapshot?')) return;
    const remote = await downloadEncryptedSnapshot(config);
    if (remote.status === 'empty') { setSyncStatus('There is no remote snapshot to delete.'); return; }
    const result = await deleteEncryptedSnapshot({ ...config, etag: remote.etag });
    setSyncStatus(result.status === 'deleted' ? 'Remote snapshot deleted.' : 'Snapshot changed before deletion; refresh and retry.');
  } catch (error) { setSyncStatus(`Delete failed: ${error.message}`); }
}

function renderSuggestions() {
  const policy = getPolicy();
  if (policy.restrictedMode) {
    suggestionChips.innerHTML = '<span style="font-size:11px;color:var(--danger)">Password Mode</span>';
    return;
  }
  if (typing.targetsFrozen) return;
  const list = typing.getSuggestions(currentWordBuffer, policy);
  suggestionChips.innerHTML = list.map((w) => `<button class="suggestion-chip">${escapeHtml(w)}</button>`).join('');
  suggestionChips.querySelectorAll('.suggestion-chip').forEach((btn) => {
    btn.addEventListener('pointerdown', () => typing.freezeTargets());
    btn.addEventListener('pointerup', () => typing.unfreezeTargets());
    btn.addEventListener('click', () => {
      typing.unfreezeTargets();
      const replacement = btn.textContent;
      if (currentWordBuffer.length > 0) {
        const pos = hostInput.selectionStart;
        hostInput.value = hostInput.value.slice(0, pos - currentWordBuffer.length) + replacement + ' ' + hostInput.value.slice(pos);
        hostInput.selectionStart = hostInput.selectionEnd = pos - currentWordBuffer.length + replacement.length + 1;
        currentWordBuffer = '';
      } else {
        insertAtCursor(replacement + ' ');
      }
      renderSuggestions();
    });
  });
}

const ACCENT_MAP = {
  e: ['é', 'è', 'ê', 'ë', '€'], a: ['à', 'â', 'ä', 'æ', '@'], c: ['ç', '©'],
  n: ['ñ'], o: ['ô', 'ö', 'œ', '°'], u: ['ù', 'û', 'ü'], s: ['ß', '$'], i: ['î', 'ï'],
  '1': ['¹', '½'], '2': ['²', '⅔'], '3': ['³', '¾'], '0': ['°', '∅'],
};

function showAccentPopup(anchorEl, chars) {
  document.querySelectorAll('.accent-popup').forEach((p) => p.remove());
  const popup = document.createElement('div');
  popup.className = 'accent-popup';
  const rect = anchorEl.getBoundingClientRect();
  popup.style.left = `${Math.max(8, Math.min(window.innerWidth - 220, rect.left))}px`;
  popup.style.top = `${Math.max(8, rect.top - 48)}px`;
  popup.innerHTML = chars.map((ch) => `<button type="button">${escapeHtml(ch)}</button>`).join('');
  popup.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => { triggerHaptic('tap', b); insertAtCursor(b.textContent); popup.remove(); });
  });
  document.body.appendChild(popup);
  setTimeout(() => document.addEventListener('click', () => popup.remove(), { once: true }), 10);
}

function renderKeyboard() {
  const policy = getPolicy();
  let rows;
  if (policy.recommendedLayout === 'numeric' || policy.recommendedLayout === 'decimal' || policy.recommendedLayout === 'phone') {
    rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', '⌫']];
  } else if (policy.recommendedLayout === 'math') {
    rows = [['1', '2', '3', '+', '-'], ['4', '5', '6', '*', '/'], ['7', '8', '9', '^', '='], ['(', '0', ')', '.', '⌫']];
  } else if (policy.recommendedLayout === 'code') {
    rows = [
      ['{', '}', '(', ')', '[', ']', ';', '=', '=>', '⌫'],
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['⇧', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'space', '⏎'],
    ];
  } else {
    rows = [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['⇧', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '⌫'],
      policy.recommendedLayout === 'email'
        ? ['123', '@', 'space', '.com', '⏎']
        : policy.recommendedLayout === 'url'
        ? ['123', '/', 'space', '.', '⏎']
        : ['123', 'globe', 'space', '.', '⏎'],
    ];
  }

  keyboardKeys.innerHTML = rows.map((row) => `
    <div class="key-row">
      ${row.map((k) => {
        const label = k === '⇧' && shiftState === 2 ? '⇪' : shiftState > 0 && k.length === 1 ? k.toUpperCase() : k;
        const cls = k === 'space' ? 'key space' : ['⇧', '⌫', '123', 'globe', '⏎'].includes(k) ? 'key fn' : 'key';
        const content = k === 'globe' ? uiIcon('globe') : escapeHtml(label);
        const aria = k === 'globe' ? 'Switch keyboard' : label;
        return `<button class="${cls}" data-key="${escapeHtml(k)}" aria-label="${escapeHtml(aria)}">${content}</button>`;
      }).join('')}
    </div>
  `).join('');

  keyboardKeys.querySelectorAll('.key').forEach((btn) => {
    let pressTimer = null;
    let longPressed = false;
    const key = btn.dataset.key;
    btn.addEventListener('pointerdown', () => {
      longPressed = false;
      if (ACCENT_MAP[key]) {
        pressTimer = setTimeout(() => { longPressed = true; triggerHaptic('long', btn); showAccentPopup(btn, ACCENT_MAP[key]); }, 380);
      }
    });
    btn.addEventListener('pointerup', () => clearTimeout(pressTimer));
    btn.addEventListener('pointerleave', () => clearTimeout(pressTimer));
    btn.addEventListener('click', () => {
      if (longPressed) return;
      triggerHaptic('tap', btn);
      handleKeyPress(key);
    });
  });
}

function handleKeyPress(k) {
  const policy = getPolicy();
  if (k === '⇧') {
    const now = Date.now();
    shiftState = (now - lastShiftTap < 350) ? 2 : (shiftState === 0 ? 1 : 0);
    lastShiftTap = now;
    renderKeyboard();
    return;
  }
  if (k === '⌫') {
    const pos = hostInput.selectionStart;
    if (pos > 0) {
      hostInput.value = hostInput.value.slice(0, pos - 1) + hostInput.value.slice(pos);
      hostInput.selectionStart = hostInput.selectionEnd = pos - 1;
      currentWordBuffer = currentWordBuffer.slice(0, -1);
      renderSuggestions();
    }
    return;
  }
  if (k === 'space' || k === '⏎') {
    const now = Date.now();
    if (k === 'space' && now - lastSpaceTap < 320 && typing.shouldInsertDoubleSpacePeriod(hostInput.value.slice(0, hostInput.selectionStart))) {
      const pos = hostInput.selectionStart;
      hostInput.value = hostInput.value.slice(0, pos - 1) + '. ' + hostInput.value.slice(pos);
      hostInput.selectionStart = hostInput.selectionEnd = pos + 1;
      lastSpaceTap = 0;
      return;
    }
    if (k === 'space') lastSpaceTap = now;
    if (currentWordBuffer) {
      const res = typing.commitWord(currentWordBuffer, policy);
      if (res.autocorrected) {
        const pos = hostInput.selectionStart;
        hostInput.value = hostInput.value.slice(0, pos - currentWordBuffer.length) + res.output + hostInput.value.slice(pos);
        hostInput.selectionStart = hostInput.selectionEnd = pos - currentWordBuffer.length + res.output.length;
        lastAutocorrect = { original: res.original, corrected: res.output };
        autocorrectNotice.innerHTML = `Autocorrected "${escapeHtml(res.original)}" → "${escapeHtml(res.output)}" <button id="restoreCorrBtn" class="btn-small">Restore (Correction Lock)</button>`;
        autocorrectNotice.classList.remove('hidden');
        document.getElementById('restoreCorrBtn')?.addEventListener('click', () => {
          typing.restoreRejectedCorrection(lastAutocorrect.original);
          hostInput.value = hostInput.value.replace(lastAutocorrect.corrected, lastAutocorrect.original);
          autocorrectNotice.classList.add('hidden');
        });
      }
      currentWordBuffer = '';
    }
    insertAtCursor(k === 'space' ? ' ' : '\n');
    renderSuggestions();
    return;
  }
  if (k === '123' || k === 'globe') return;
  const ch = shiftState > 0 && k.length === 1 ? k.toUpperCase() : k;
  if (shiftState === 1) { shiftState = 0; renderKeyboard(); }
  currentWordBuffer += ch;
  insertAtCursor(ch);
  renderSuggestions();
}

// Drag & swipe gesture arbitration on dedicated Result Window zones
let handleStartY = null;
windowHandle.addEventListener('pointerdown', (e) => { handleStartY = e.clientY; });
windowHandle.addEventListener('pointerup', (e) => {
  if (handleStartY === null) return;
  const dy = e.clientY - handleStartY;
  handleStartY = null;
  if (dy < -25) { book.expandStep(); renderWindowChrome(); }
  else if (dy > 25) { book.collapseStep(); renderWindowChrome(); }
});

let topbarStartX = null;
rwTopbar.addEventListener('pointerdown', (e) => { topbarStartX = e.clientX; });
rwTopbar.addEventListener('pointerup', (e) => {
  if (topbarStartX === null) return;
  const dx = e.clientX - topbarStartX;
  topbarStartX = null;
  if (dx > 40) { book.swipeRight(); renderWelcome(); }
  else if (dx < -40) { book.swipeLeft(); renderWelcome(); }
});

rwCanvas.addEventListener('scroll', () => book.saveDraftAndScroll(followupInput.value, rwCanvas.scrollTop));

// Independent Toolbar Collapse Controls
toggleTb1Btn.addEventListener('click', () => {
  tb1Collapsed = !tb1Collapsed;
  toolbar1.classList.toggle('hidden', tb1Collapsed);
  toggleTb1Btn.textContent = tb1Collapsed ? '▸ Toolbar 1 (Undo & Edit)' : '▾ Toolbar 1 (Undo & Edit)';
});
toggleTb2Btn.addEventListener('click', () => {
  tb2Collapsed = !tb2Collapsed;
  toolbar2.classList.toggle('hidden', tb2Collapsed);
  toggleTb2Btn.textContent = tb2Collapsed ? '▸ Toolbar 2 (7 Tools • Omni AI)' : '▾ Toolbar 2 (7 Tools • Omni AI)';
});

// Toolbar 1 Controls
document.getElementById('tbUndoBtn').addEventListener('click', () => { const u = undoMgr.undo(); if (u) hostInput.value = u.restoredText; });
document.getElementById('tbRedoBtn').addEventListener('click', () => { const r = undoMgr.redo(); if (r) hostInput.value = r.appliedText; });
document.getElementById('tbCursorLeftBtn').addEventListener('click', () => { const p = Math.max(0, hostInput.selectionStart - 1); hostInput.focus(); hostInput.selectionStart = hostInput.selectionEnd = p; });
document.getElementById('tbCursorRightBtn').addEventListener('click', () => { const p = Math.min(hostInput.value.length, hostInput.selectionStart + 1); hostInput.focus(); hostInput.selectionStart = hostInput.selectionEnd = p; });
document.getElementById('tbDelWordBtn').addEventListener('click', () => {
  const pos = hostInput.selectionStart;
  const trimmed = hostInput.value.slice(0, pos).replace(/\S+\s*$/, '');
  undoMgr.record({ operationType: 'DELETE_WORD', beforeText: hostInput.value, afterText: trimmed + hostInput.value.slice(pos) });
  hostInput.value = trimmed + hostInput.value.slice(pos);
  hostInput.selectionStart = hostInput.selectionEnd = trimmed.length;
});
document.getElementById('tbSelectAllBtn').addEventListener('click', () => { hostInput.focus(); hostInput.select(); });
document.getElementById('tbFindReplaceBtn').addEventListener('click', openFindReplaceTool);
document.getElementById('tbHistoryBtn').addEventListener('click', openOperationHistory);

// Toolbar 2 Controls (7 Tools with Omni AI in 4th center slot)
document.querySelectorAll('#toolbar2 .dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    triggerHaptic('ai', btn);
    const tool = btn.dataset.tool;
    if (tool === 'translate') openTranslateTool();
    else if (tool === 'clipboard') openVaultTool();
    else if (tool === 'select') openSelectTool();
    else if (tool === 'septante-ai') { book.setWindowState('expanded'); renderWelcome(); }
    else if (tool === 'calculator') openCalculatorTool();
    else if (tool === 'voice') openVoiceTool();
    else if (tool === 'more') openMoreDrawer();
  });
});

// Topbar & Result Window Controls
fieldTypeSelect.addEventListener('change', updatePolicyUI);
autocorrectModeSelect.addEventListener('change', () => { typing.mode = autocorrectModeSelect.value; });
layoutModeSelect.addEventListener('change', () => {
  const m = layoutModeSelect.value;
  keyboardContainer.classList.toggle('one-left', m === 'one_left');
  keyboardContainer.classList.toggle('one-right', m === 'one_right');
  document.body.classList.toggle('high-contrast', m === 'high_contrast');
  document.body.classList.toggle('dyslexia-spacing', m === 'dyslexia');
  document.body.classList.toggle('reduced-motion', m === 'reduced_motion');
});
document.getElementById('themeToggle').addEventListener('click', () => {
  document.body.classList.toggle('theme-light');
  document.body.classList.toggle('theme-dark');
});
document.getElementById('tourBtn').addEventListener('click', openOnboardingTour);
document.getElementById('privacyBtn').addEventListener('click', openPrivacyDashboard);
document.getElementById('selectSampleBtn').addEventListener('click', openSelectTool);
document.getElementById('saveClipBtn').addEventListener('click', () => {
  const res = vault.saveClip({ content: hostInput.value, sourceCaptureMethod: 'manual' });
  if (res.saved) openVaultTool();
});
document.getElementById('discListBtn').addEventListener('click', openDiscussionLibrary);
document.getElementById('expandBtn').addEventListener('click', () => { book.expandStep(); renderWindowChrome(); });
document.getElementById('collapseBtn').addEventListener('click', () => { book.collapseStep(); renderWindowChrome(); });
document.getElementById('closeWindowBtn').addEventListener('click', () => { book.setWindowState('minimized'); renderWindowChrome(); });
document.getElementById('reopenWindowBtn').addEventListener('click', () => { book.setWindowState('expanded'); renderWindowChrome(); });
document.getElementById('prevDiscBtn').addEventListener('click', () => { book.swipeRight(); renderWelcome(); });
document.getElementById('nextDiscBtn').addEventListener('click', () => { book.swipeLeft(); renderWelcome(); });

document.getElementById('followupSendBtn').addEventListener('click', () => {
  const q = followupInput.value.trim();
  if (!q) return;
  followupInput.value = '';
  if (q.startsWith('/')) {
    const prev = snippets.renderPreview(q, { name: 'Camille', email: 'camille@omnitype.app', amount: '$500', ref: 'INV-42', deadline: '2026-12-31' });
    book.addMessage({ role: 'assistant', content: `Snippet Preview (${q}):\n${prev.rendered}` });
    renderWelcome();
    return;
  }
  book.addMessage({ role: 'user', content: q });
  let reply;
  try {
    const res = q.includes('x^2') && q.includes('=')
      ? solveQuadraticEquation(q)
      : q.includes('=')
      ? solveLinearEquation(q)
      : evaluateExpression(q);
    reply = res.roots ? `Roots: ${res.roots.join(', ')}\n${res.steps.join('\n')}` : res.solution !== undefined ? `x = ${res.solution}\n${res.steps.join('\n')}` : `${res.value}\n${res.steps.join('\n')}`;
  } catch {
    const chained = runCustomInstruction(q, getSelectedOrAllText().text, { sourceLang: translator.sourceLang });
    reply = chained.stepsApplied.length ? `${chained.note}\n\n${chained.text}` : `Omni AI (local): "${q}" — use Select, Translate, Calc, Vault, or 226+ Tools.`;
  }
  book.addMessage({ role: 'assistant', content: reply });
  renderWelcome();
});

updatePolicyUI();
renderWelcome();
