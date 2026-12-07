import { getFieldPolicy } from '/core/ts/src/context.mjs';
import { classifyTextObject } from '/core/ts/src/objects.mjs';
import { recommendActions } from '/core/ts/src/actions.mjs';
import { evaluateExpression, solveLinearEquation, convertUnit } from '/core/ts/src/math.mjs';
import { computeWordDiff, verifyProtectedSpans, UndoRedoManager } from '/core/ts/src/diff_undo.mjs';
import { DiscussionBook } from '/core/ts/src/discussion_book.mjs';
import { ClipboardVault } from '/core/ts/src/clipboard_vault.mjs';
import { TranslationComposer } from '/core/ts/src/translate.mjs';
import { exportClips } from '/core/ts/src/exporters.mjs';
import { TypingEngine } from '/core/ts/src/typing_engine.mjs';
import { PrivacyDashboardState } from '/core/ts/src/privacy.mjs';
import { lookupDictionary, runLocalTransform } from '/core/ts/src/transform.mjs';
import { SnippetManager } from '/core/ts/src/snippets.mjs';
import { NotesAndStudyStore } from '/core/ts/src/notes_study.mjs';
import { CAPABILITIES_CATALOG, searchAllCapabilities, getCapabilityCategories } from '/core/ts/src/capabilities_catalog.mjs';
import { convertCase, countTextStats, deduplicateLines, cleanWhitespace, maskSensitivePII } from '/core/ts/src/extra_tools.mjs';

const hostInput = document.getElementById('hostInput');
const fieldTypeSelect = document.getElementById('fieldTypeSelect');
const policyBadge = document.getElementById('policyBadge');
const resultWindow = document.getElementById('resultWindow');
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
const hapticsSelect = document.getElementById('hapticsSelect');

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

const book = new DiscussionBook();
const vault = new ClipboardVault({ defaultRetention: '30d' });
const undoMgr = new UndoRedoManager();
const typing = new TypingEngine({ mode: 'balanced' });
const translator = new TranslationComposer({ sourceLang: 'en', targetLang: 'fr', mode: 'composer' });
const privacyState = new PrivacyDashboardState();
const snippets = new SnippetManager();
const notesStore = new NotesAndStudyStore();

let shiftOn = false;
let currentWordBuffer = '';
let lastAutocorrect = null;
let tb1Collapsed = false;
let tb2Collapsed = false;

vault.saveClip({
  content: 'Septante v1 keeps ordinary typing 100% offline and protects passwords automatically.',
  title: 'Septante Privacy Guarantee',
  isPinned: true,
  collection: 'Notes',
  tags: ['privacy', 'septante'],
});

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
    policyBadge.textContent = 'Local-First Active';
    policyBadge.className = 'badge badge-ok';
    rwPrivacyLabel.textContent = 'Local';
  }
  renderKeyboard();
  renderSuggestions();
}

function renderWindowChrome() {
  const active = book.getActive();
  resultWindow.className = `result-window state-${active.window_state}`;
  minimizedBar.classList.toggle('hidden', active.window_state !== 'minimized' && active.window_state !== 'closed');
  rwTitle.textContent = active.title === 'Welcome to OmniType' ? 'Welcome to Septante AI' : active.title;
  discCounter.textContent = `${book.activeIndex + 1} / ${book.discussions.length}`;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
    return;
  }
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Septante AI Workspace</strong> — Centered in Toolbar 2 (slot 4 of 7). Both Toolbar 1 (Undo &amp; Edit) and Toolbar 2 (7 Tools) collapse independently.
      <div class="row-actions">
        <button class="btn-small" id="quickSelectBtn">✨ Analyze Host Text</button>
        <button class="btn-small" id="quickSnipBtn">⚡ Snippets (/signature)</button>
        <button class="btn-small" id="quickNotesBtn">📝 Notes &amp; Flashcards</button>
        <button class="btn-small" id="quickCapsBtn">⋯ Browse ${CAPABILITIES_CATALOG.length} Capabilities</button>
      </div>
    </div>
  `;
  document.getElementById('quickSelectBtn')?.addEventListener('click', openSelectTool);
  document.getElementById('quickSnipBtn')?.addEventListener('click', openSnippetsTool);
  document.getElementById('quickNotesBtn')?.addEventListener('click', openNotesTool);
  document.getElementById('quickCapsBtn')?.addEventListener('click', openMoreDrawer);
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

  rwCanvas.innerHTML = `
    <div class="card">
      <div><strong>Detected Object:</strong> <code>${obj.type}</code> (${sel.isSelection ? 'selection' : 'full field'})</div>
      <div class="row-actions">
        ${recs.all.map((a) => `<button class="btn-small action-run" data-action="${a.id}">${a.label}</button>`).join('')}
      </div>
      <div id="transformPreview" style="margin-top:10px"></div>
    </div>
  `;
  rwCanvas.querySelectorAll('.action-run').forEach((btn) => {
    btn.addEventListener('click', () => {
      const actionId = btn.dataset.action;
      if (actionId === 'SAVE_CLIP') {
        vault.saveClip({ content: sel.text, sourceCaptureMethod: 'manual' });
        document.getElementById('transformPreview').innerHTML = `<div class="badge badge-ok">Saved to Clipboard Vault!</div>`;
        return;
      }
      const res = runLocalTransform(actionId, sel.text, { sourceLang: translator.sourceLang, targetLang: translator.targetLang });
      const diff = computeWordDiff(sel.text, res.text);
      const check = verifyProtectedSpans(sel.text, res.text);
      const diffHtml = diff.map((d) => {
        if (d.type === 'added') return `<span class="diff-added">${escapeHtml(d.value)}</span>`;
        if (d.type === 'removed') return `<span class="diff-removed">${escapeHtml(d.value)}</span>`;
        return escapeHtml(d.value);
      }).join('');
      document.getElementById('transformPreview').innerHTML = `
        <div style="font-size:12px;color:var(--muted)">${escapeHtml(res.note)}</div>
        <div style="margin:6px 0;padding:8px;background:var(--surface-2);border-radius:6px">${diffHtml}</div>
        ${check.warnings.length ? `<div class="badge badge-warn">${escapeHtml(check.warnings.join(' '))}</div>` : ''}
        <div class="row-actions">
          <button class="btn-primary btn-small" id="applyReplaceBtn">Replace</button>
          <button class="btn-small" id="copyResultBtn">Copy</button>
        </div>
      `;
      document.getElementById('applyReplaceBtn')?.addEventListener('click', () => applyTextToHost(res.text, actionId, sel));
      document.getElementById('copyResultBtn')?.addEventListener('click', () => navigator.clipboard?.writeText(res.text));
    });
  });
}

function openCalculatorTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Deterministic Calculator, Algebra &amp; Units</strong>
      <div class="row-actions">
        <input id="calcExprInput" type="text" value="15% of 240" style="flex:1" />
        <button id="calcRunBtn" class="btn-primary btn-small">Solve</button>
      </div>
      <div class="row-actions">
        <input id="unitVal" type="number" value="100" style="width:75px" />
        <input id="unitFrom" type="text" value="c" style="width:50px" />
        <span>→</span>
        <input id="unitTo" type="text" value="f" style="width:50px" />
        <button id="unitRunBtn" class="btn-small">Convert</button>
      </div>
      <div id="calcOutput" style="margin-top:8px"></div>
    </div>
  `;
  const runCalc = () => {
    const out = document.getElementById('calcOutput');
    const expr = document.getElementById('calcExprInput').value;
    try {
      const res = expr.includes('=') ? solveLinearEquation(expr) : evaluateExpression(expr);
      const val = res.solution !== undefined ? `x = ${res.solution}` : String(res.value);
      out.innerHTML = `<div><strong>${escapeHtml(val)}</strong></div><div style="font-size:12px;color:var(--muted)">${res.steps.map(escapeHtml).join(' | ')}</div>
      <div class="row-actions"><button class="btn-small" id="insertCalcBtn">Insert</button></div>`;
      document.getElementById('insertCalcBtn')?.addEventListener('click', () => insertAtCursor(val));
    } catch (e) {
      out.innerHTML = `<span class="badge badge-warn">${escapeHtml(e.message)}</span>`;
    }
  };
  document.getElementById('calcRunBtn')?.addEventListener('click', runCalc);
  document.getElementById('unitRunBtn')?.addEventListener('click', () => {
    const out = document.getElementById('calcOutput');
    try {
      const r = convertUnit(Number(document.getElementById('unitVal').value), document.getElementById('unitFrom').value, document.getElementById('unitTo').value);
      out.innerHTML = `<strong>${r.value} ${escapeHtml(r.to)}</strong> (${r.category})`;
    } catch (e) {
      out.innerHTML = `<span class="badge badge-warn">${escapeHtml(e.message)}</span>`;
    }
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
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>Septante Translate Composer</strong>
        <button id="swapLangBtn" class="btn-small">${translator.sourceLang.toUpperCase()} ↔ ${translator.targetLang.toUpperCase()}</button>
      </div>
      <textarea id="trSource" rows="2" placeholder="Source buffer (kept separate from host field)...">${escapeHtml(translator.sourceBuffer || 'Hello, thank you')}</textarea>
      <div id="trTarget" style="padding:8px;background:var(--surface-2);border-radius:6px;margin-top:6px"></div>
      <div class="row-actions">
        <button id="insertTrBtn" class="btn-primary btn-small">Insert Translation</button>
      </div>
    </div>
  `;
  const srcEl = document.getElementById('trSource');
  const tgtEl = document.getElementById('trTarget');
  const refresh = () => {
    const res = translator.updateSource(srcEl.value);
    tgtEl.dir = res.isRtl ? 'rtl' : 'ltr';
    tgtEl.textContent = res.targetBuffer;
  };
  srcEl.addEventListener('input', refresh);
  document.getElementById('swapLangBtn').addEventListener('click', () => { translator.swapLanguages(); openTranslateTool(); });
  document.getElementById('insertTrBtn').addEventListener('click', () => insertAtCursor(translator.targetBuffer));
  refresh();
}

function openVaultTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const renderList = (query = '') => {
    const items = vault.search(query);
    const listEl = document.getElementById('vaultList');
    listEl.innerHTML = items.map((c) => `
      <div class="card" style="margin-top:6px">
        <div style="display:flex;justify-content:space-between">
          <strong>${escapeHtml(c.title)}</strong>
          <span style="font-size:11px;color:var(--muted)">${c.is_pinned ? '📌 Pinned' : c.retention_policy}</span>
        </div>
        <div style="font-size:13px;margin-top:4px">${escapeHtml(c.content)}</div>
        <div class="row-actions">
          <button class="btn-small v-insert" data-id="${c.clip_id}">Insert</button>
          <button class="btn-small v-pin" data-id="${c.clip_id}">${c.is_pinned ? 'Unpin' : 'Pin'}</button>
          <button class="btn-small v-exp" data-fmt="docx" data-id="${c.clip_id}">.docx</button>
          <button class="btn-small v-exp" data-fmt="markdown" data-id="${c.clip_id}">.md</button>
        </div>
      </div>
    `).join('') || '<div style="color:var(--muted)">No matching clips.</div>';

    listEl.querySelectorAll('.v-insert').forEach((b) => b.addEventListener('click', () => {
      const c = vault.clips.find((x) => x.clip_id === b.dataset.id);
      if (c) insertAtCursor(c.content);
    }));
    listEl.querySelectorAll('.v-pin').forEach((b) => b.addEventListener('click', () => {
      vault.togglePin(b.dataset.id);
      renderList(document.getElementById('vaultSearch').value);
    }));
    listEl.querySelectorAll('.v-exp').forEach((b) => b.addEventListener('click', () => {
      const c = vault.clips.find((x) => x.clip_id === b.dataset.id);
      if (c) downloadExport(b.dataset.fmt, c.title, [c]);
    }));
  };

  rwCanvas.innerHTML = `
    <div class="card">
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <input id="vaultSearch" type="text" placeholder="Search clips..." style="flex:1" />
        <button id="exportAllDocxBtn" class="btn-primary btn-small">Export All .docx</button>
        <button id="exportAllCsvBtn" class="btn-small">.csv</button>
        <button id="exportAllJsonBtn" class="btn-small">.json</button>
      </div>
      <div id="vaultList"></div>
    </div>
  `;
  document.getElementById('vaultSearch').addEventListener('input', (e) => renderList(e.target.value));
  document.getElementById('exportAllDocxBtn').addEventListener('click', () => downloadExport('docx', 'Septante_Vault', vault.search('')));
  document.getElementById('exportAllCsvBtn').addEventListener('click', () => downloadExport('csv', 'Septante_Vault', vault.search('')));
  document.getElementById('exportAllJsonBtn').addEventListener('click', () => downloadExport('json', 'Septante_Vault', vault.search('')));
  renderList('');
}

function downloadExport(format, title, clips) {
  const out = exportClips(format, { title, clips });
  const blob = new Blob([out.data], { type: out.mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9_-]+/gi, '_')}.${out.ext}`;
  a.click();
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
      <strong>Septante Voice &amp; Audio</strong>
      <p style="font-size:12px;color:var(--muted)">Explicit activation only. Zero audio retention after transcript. Android checks <code>SpeechRecognizer.isOnDeviceRecognitionAvailable()</code>; iOS uses Companion / Dictation fallback.</p>
      <div class="row-actions">
        <button id="simVoiceDictateBtn" class="btn-primary btn-small">🎙️ Simulate Dictation</button>
        <button id="simVoiceCmdBtn" class="btn-small">⚡ Voice Command ("new paragraph")</button>
      </div>
    </div>
  `;
  document.getElementById('simVoiceDictateBtn')?.addEventListener('click', () => insertAtCursor('Dictated via Septante Voice. '));
  document.getElementById('simVoiceCmdBtn')?.addEventListener('click', () => insertAtCursor('\n\n'));
}

function openSnippetsTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Snippets &amp; Dynamic Variables</strong>
      <div class="row-actions">
        ${snippets.snippets.map((s) => `<button class="btn-small snip-pick" data-sc="${escapeHtml(s.shortcut)}">${escapeHtml(s.shortcut)} (${escapeHtml(s.title)})</button>`).join('')}
      </div>
      <div id="snipPreview" style="margin-top:8px"></div>
    </div>
  `;
  rwCanvas.querySelectorAll('.snip-pick').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = snippets.renderPreview(btn.dataset.sc, { name: 'Camille', email: 'camille@septante.ai' });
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
      <strong>Quick Notes &amp; Flashcards</strong>
      <div class="row-actions">
        <input id="quickNoteInput" type="text" placeholder="Save a quick note..." style="flex:1" />
        <button id="addNoteBtn" class="btn-primary btn-small">Save Note</button>
      </div>
      <div id="notesList" style="margin-top:8px">${notesStore.notes.map((n) => `<div class="card">${escapeHtml(n.body)}</div>`).join('') || '<span style="color:var(--muted)">No notes yet.</span>'}</div>
    </div>
  `;
  document.getElementById('addNoteBtn')?.addEventListener('click', () => {
    const val = document.getElementById('quickNoteInput').value.trim();
    if (val) { notesStore.addNote({ body: val }); openNotesTool(); }
  });
}

function openMoreDrawer() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const cats = getCapabilityCategories();
  rwCanvas.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <strong>Septante Capabilities Directory (${CAPABILITIES_CATALOG.length} Tools)</strong>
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
    document.querySelectorAll('.cap-run-item').forEach((btn) => {
      btn.addEventListener('click', () => runCapabilityById(btn.dataset.capId));
    });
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
  if (capId.startsWith('priv_')) return openPrivacyDashboard();
  if (capId === 'pain_case_converter') {
    applyTextToHost(convertCase(sel.text, 'title'), 'CASE_TITLE', sel);
    return openSelectTool();
  }
  if (capId === 'pain_word_char_count') {
    const st = countTextStats(sel.text);
    rwCanvas.innerHTML = `<div class="card"><strong>Word &amp; Character Counter</strong><p>${st.words} words • ${st.chars} chars (${st.charsNoSpaces} no spaces) • ${st.lines} lines • ~${st.readingMinutes} min read</p></div>`;
    return;
  }
  if (capId === 'pain_dedupe_lines') {
    applyTextToHost(deduplicateLines(sel.text, true), 'DEDUPE_LINES', sel);
    return;
  }
  if (capId === 'pain_strip_whitespace') {
    applyTextToHost(cleanWhitespace(sel.text), 'CLEAN_WHITESPACE', sel);
    return;
  }
  if (capId === 'priv_redact_pii') {
    applyTextToHost(maskSensitivePII(sel.text), 'MASK_PII', sel);
    return;
  }
  openSelectTool();
}

function openPrivacyDashboard() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Septante Privacy &amp; Trust Dashboard</strong>
      <p style="font-size:13px;color:var(--muted)">Mode: <code>${privacyState.mode}</code> • Telemetry Opt-In: <code>${privacyState.telemetryOptIn}</code> • Raw text logging: <strong>NEVER</strong></p>
      <div class="row-actions">
        <button id="clearVaultBtn" class="btn-small">Clear Clipboard Vault</button>
      </div>
    </div>
  `;
  document.getElementById('clearVaultBtn')?.addEventListener('click', () => { vault.clearAll(); openPrivacyDashboard(); });
}

function renderSuggestions() {
  const policy = getPolicy();
  if (policy.restrictedMode) {
    suggestionChips.innerHTML = '<span style="font-size:11px;color:var(--danger)">Password Mode</span>';
    return;
  }
  const list = typing.getSuggestions(currentWordBuffer, policy);
  suggestionChips.innerHTML = list.map((w) => `<button class="suggestion-chip">${escapeHtml(w)}</button>`).join('');
  suggestionChips.querySelectorAll('.suggestion-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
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

function renderKeyboard() {
  const policy = getPolicy();
  const rows = policy.recommendedLayout === 'numeric'
    ? [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', '⌫']]
    : [
        ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
        ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
        ['⇧', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '⌫'],
        ['123', '🌐', 'space', '.', '⏎'],
      ];

  keyboardKeys.innerHTML = rows.map((row) => `
    <div class="key-row">
      ${row.map((k) => {
        const label = shiftOn && k.length === 1 ? k.toUpperCase() : k;
        const cls = k === 'space' ? 'key space' : ['⇧', '⌫', '123', '🌐', '⏎'].includes(k) ? 'key fn' : 'key';
        return `<button class="${cls}" data-key="${escapeHtml(k)}">${escapeHtml(label)}</button>`;
      }).join('')}
    </div>
  `).join('');

const ACCENT_MAP = {
  e: ['é', 'è', 'ê', 'ë', '€'],
  a: ['à', 'â', 'ä', 'æ', '@'],
  c: ['ç', '©'],
  n: ['ñ'],
  o: ['ô', 'ö', 'œ', '°'],
  u: ['ù', 'û', 'ü'],
  s: ['ß', '$'],
  i: ['î', 'ï'],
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
    b.addEventListener('click', () => {
      triggerHaptic('tap', b);
      insertAtCursor(b.textContent);
      popup.remove();
    });
  });
  document.body.appendChild(popup);
  setTimeout(() => document.addEventListener('click', () => popup.remove(), { once: true }), 10);
}

  keyboardKeys.querySelectorAll('.key').forEach((btn) => {
    let pressTimer = null;
    let longPressed = false;
    const key = btn.dataset.key;
    btn.addEventListener('pointerdown', () => {
      longPressed = false;
      if (ACCENT_MAP[key]) {
        pressTimer = setTimeout(() => {
          longPressed = true;
          triggerHaptic('long', btn);
          showAccentPopup(btn, ACCENT_MAP[key]);
        }, 380);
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
  if (k === '⇧') { shiftOn = !shiftOn; renderKeyboard(); return; }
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
  if (k === '123' || k === '🌐') return;
  const ch = shiftOn ? k.toUpperCase() : k;
  if (shiftOn) { shiftOn = false; renderKeyboard(); }
  currentWordBuffer += ch;
  insertAtCursor(ch);
  renderSuggestions();
}

// Independent Toolbar Collapse Controls
toggleTb1Btn.addEventListener('click', () => {
  tb1Collapsed = !tb1Collapsed;
  toolbar1.classList.toggle('hidden', tb1Collapsed);
  toggleTb1Btn.textContent = tb1Collapsed ? '▸ Toolbar 1 (Undo & Edit)' : '▾ Toolbar 1 (Undo & Edit)';
});
toggleTb2Btn.addEventListener('click', () => {
  tb2Collapsed = !tb2Collapsed;
  toolbar2.classList.toggle('hidden', tb2Collapsed);
  toggleTb2Btn.textContent = tb2Collapsed ? '▸ Toolbar 2 (7 Tools • Septante AI)' : '▾ Toolbar 2 (7 Tools • Septante AI)';
});

// Toolbar 1 Buttons (Undo, Redo, Cursor, Word Delete, Select All)
document.getElementById('tbUndoBtn').addEventListener('click', () => {
  const u = undoMgr.undo();
  if (u) hostInput.value = u.restoredText;
});
document.getElementById('tbRedoBtn').addEventListener('click', () => {
  const r = undoMgr.redo();
  if (r) hostInput.value = r.appliedText;
});
document.getElementById('tbCursorLeftBtn').addEventListener('click', () => {
  const p = Math.max(0, hostInput.selectionStart - 1);
  hostInput.focus();
  hostInput.selectionStart = hostInput.selectionEnd = p;
});
document.getElementById('tbCursorRightBtn').addEventListener('click', () => {
  const p = Math.min(hostInput.value.length, hostInput.selectionStart + 1);
  hostInput.focus();
  hostInput.selectionStart = hostInput.selectionEnd = p;
});
document.getElementById('tbDelWordBtn').addEventListener('click', () => {
  const pos = hostInput.selectionStart;
  const before = hostInput.value.slice(0, pos);
  const trimmed = before.replace(/\S+\s*$/, '');
  undoMgr.record({ operationType: 'DELETE_WORD', beforeText: hostInput.value, afterText: trimmed + hostInput.value.slice(pos) });
  hostInput.value = trimmed + hostInput.value.slice(pos);
  hostInput.selectionStart = hostInput.selectionEnd = trimmed.length;
});
document.getElementById('tbSelectAllBtn').addEventListener('click', () => {
  hostInput.focus();
  hostInput.select();
});

// Toolbar 2 (7 Tools with Septante AI in 4th center slot)
document.querySelectorAll('#toolbar2 .dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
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
document.getElementById('themeToggle').addEventListener('click', () => {
  document.body.classList.toggle('theme-light');
  document.body.classList.toggle('theme-dark');
});
document.getElementById('privacyBtn').addEventListener('click', openPrivacyDashboard);
document.getElementById('selectSampleBtn').addEventListener('click', openSelectTool);
document.getElementById('saveClipBtn').addEventListener('click', () => {
  const res = vault.saveClip({ content: hostInput.value, sourceCaptureMethod: 'manual' });
  if (res.saved) openVaultTool();
});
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
    const prev = snippets.renderPreview(q, { name: 'Camille', email: 'camille@septante.ai' });
    book.addMessage({ role: 'assistant', content: `Snippet Preview (${q}):\n${prev.rendered}` });
    renderWelcome();
    return;
  }
  book.addMessage({ role: 'user', content: q });
  let reply;
  try {
    const res = q.includes('=') ? solveLinearEquation(q) : evaluateExpression(q);
    reply = res.solution !== undefined ? `x = ${res.solution}\n${res.steps.join('\n')}` : `${res.value}\n${res.steps.join('\n')}`;
  } catch {
    reply = `Septante AI (local): "${q}" — use Select, Translate, Calc, Vault, or 226+ Tools for deterministic execution.`;
  }
  book.addMessage({ role: 'assistant', content: reply });
  renderWelcome();
});

updatePolicyUI();
renderWelcome();
