import { getFieldPolicy } from '/core/ts/src/context.mjs';
import { classifyTextObject } from '/core/ts/src/objects.mjs';
import { recommendActions, searchCapabilities } from '/core/ts/src/actions.mjs';
import { evaluateExpression, solveLinearEquation, convertUnit } from '/core/ts/src/math.mjs';
import { computeWordDiff, verifyProtectedSpans, UndoRedoManager } from '/core/ts/src/diff_undo.mjs';
import { DiscussionBook } from '/core/ts/src/discussion_book.mjs';
import { ClipboardVault } from '/core/ts/src/clipboard_vault.mjs';
import { TranslationComposer } from '/core/ts/src/translate.mjs';
import { generateDocx } from '/core/ts/src/docx.mjs';
import { TypingEngine } from '/core/ts/src/typing_engine.mjs';
import { PrivacyDashboardState } from '/core/ts/src/privacy.mjs';
import { lookupDictionary, runLocalTransform } from '/core/ts/src/transform.mjs';
import { executeSkill } from '/core/ts/src/skills.mjs';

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

const book = new DiscussionBook();
const vault = new ClipboardVault({ defaultRetention: '30d' });
const undoMgr = new UndoRedoManager();
const typing = new TypingEngine({ mode: 'balanced' });
const translator = new TranslationComposer({ sourceLang: 'en', targetLang: 'fr', mode: 'composer' });
const privacyState = new PrivacyDashboardState();

let shiftOn = false;
let currentWordBuffer = '';
let lastAutocorrect = null;
let suggestionsCollapsed = false;

// Seed one sample clip so Vault is immediately rich
vault.saveClip({
  content: 'OmniType keeps ordinary typing 100% offline and protects passwords automatically.',
  title: 'OmniType Privacy Note',
  isPinned: true,
  collection: 'Notes',
  tags: ['privacy', 'omnitype'],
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
  rwTitle.textContent = active.title;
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
    return;
  }
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Omni Result Window</strong> — Every visual tool (Select, Translate, Calculator, Clipboard Vault, DOCX Export, Dictionary, Skills) renders right here above your keys.
      <div class="row-actions">
        <button class="btn-small" id="quickSelectBtn">✨ Analyze Host Text</button>
        <button class="btn-small" id="quickCalcBtn">🧮 Try Calculator</button>
        <button class="btn-small" id="quickVaultBtn">📋 Open Vault</button>
      </div>
    </div>
  `;
  document.getElementById('quickSelectBtn')?.addEventListener('click', openSelectTool);
  document.getElementById('quickCalcBtn')?.addEventListener('click', openCalculatorTool);
  document.getElementById('quickVaultBtn')?.addEventListener('click', openVaultTool);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getSelectedOrAllText() {
  const start = hostInput.selectionStart;
  const end = hostInput.selectionEnd;
  if (start !== end) return { text: hostInput.value.slice(start, end), isSelection: true, start, end };
  return { text: hostInput.value, isSelection: false, start: 0, end: hostInput.value.length };
}

function applyTextToHost(newText, operationType, selectionInfo) {
  const beforeFull = hostInput.value;
  let afterFull;
  if (selectionInfo?.isSelection) {
    afterFull = beforeFull.slice(0, selectionInfo.start) + newText + beforeFull.slice(selectionInfo.end);
  } else {
    afterFull = newText;
  }
  undoMgr.record({ operationType, beforeText: beforeFull, afterText: afterFull });
  hostInput.value = afterFull;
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
        ${recs.top3.map((a) => `<button class="btn-small action-run" data-action="${a.id}">${a.label}</button>`).join('')}
        ${recs.all.slice(3).map((a) => `<button class="btn-small action-run" data-action="${a.id}">${a.label}</button>`).join('')}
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
      document.getElementById('applyReplaceBtn')?.addEventListener('click', () => {
        applyTextToHost(res.text, actionId, sel);
      });
      document.getElementById('copyResultBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(res.text);
      });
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
        <input id="unitVal" type="number" value="100" style="width:80px" />
        <input id="unitFrom" type="text" value="c" style="width:55px" />
        <span>→</span>
        <input id="unitTo" type="text" value="f" style="width:55px" />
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
      <div class="row-actions"><button class="btn-small" id="insertCalcBtn">Insert into Host</button></div>`;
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
        <strong>Omni Translate Composer</strong>
        <button id="swapLangBtn" class="btn-small">${translator.sourceLang.toUpperCase()} ↔ ${translator.targetLang.toUpperCase()}</button>
      </div>
      <textarea id="trSource" rows="2" placeholder="Type source text here (kept separate from host field)...">${escapeHtml(translator.sourceBuffer || 'Hello, thank you')}</textarea>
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
  document.getElementById('swapLangBtn').addEventListener('click', () => {
    translator.swapLanguages();
    openTranslateTool();
  });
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
          <button class="btn-small v-docx" data-id="${c.clip_id}">Export .docx</button>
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
    listEl.querySelectorAll('.v-docx').forEach((b) => b.addEventListener('click', () => {
      const c = vault.clips.find((x) => x.clip_id === b.dataset.id);
      if (c) downloadDocx(c.title, [c]);
    }));
  };

  rwCanvas.innerHTML = `
    <div class="card">
      <div style="display:flex;gap:8px;align-items:center">
        <input id="vaultSearch" type="text" placeholder="Search clips by title, body, tags..." style="flex:1" />
        <button id="exportAllDocxBtn" class="btn-primary btn-small">Export All .docx</button>
      </div>
      <div id="vaultList"></div>
    </div>
  `;
  document.getElementById('vaultSearch').addEventListener('input', (e) => renderList(e.target.value));
  document.getElementById('exportAllDocxBtn').addEventListener('click', () => {
    downloadDocx('OmniType Vault Export', vault.search(''));
  });
  renderList('');
}

function downloadDocx(title, clips) {
  const bytes = generateDocx({ title, clips });
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9_-]+/gi, '_')}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

function openDictionaryTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const sel = getSelectedOrAllText().text.split(/\s+/)[0] || 'omnitype';
  const entry = lookupDictionary(sel);
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>${escapeHtml(entry.word)}</strong> <span style="color:var(--muted)">${escapeHtml(entry.pos)} ${escapeHtml(entry.ipa || '')}</span>
      <p>${escapeHtml(entry.def)}</p>
      ${entry.synonyms.length ? `<div>Synonyms: ${entry.synonyms.map(escapeHtml).join(', ')}</div>` : ''}
    </div>
  `;
}

function openSkillsTool() {
  book.setWindowState('expanded');
  renderWindowChrome();
  const manifest = {
    id: 'builtin.polish-and-translate-fr',
    name: 'Polish & Translate to French',
    version: '1.0.0',
    description: 'Proofreads text locally and translates to French.',
    author: 'OmniType',
    license: 'MIT',
    input_types: ['sentence'],
    output_type: 'translation',
    permissions: ['text.read_selection', 'text.transform'],
    local_only: true,
    steps: [{ action: 'PROOFREAD' }, { action: 'TRANSLATE', options: { sourceLang: 'en', targetLang: 'fr' } }],
  };
  const sel = getSelectedOrAllText();
  const res = executeSkill(manifest, sel.text, ['text.read_selection', 'text.transform']);
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Skill: ${escapeHtml(manifest.name)}</strong>
      <div style="font-size:12px;color:var(--muted)">Local-only • Steps: ${res.trace.map((t) => t.action).join(' → ')}</div>
      <div style="margin-top:8px;padding:8px;background:var(--surface-2);border-radius:6px">${escapeHtml(res.output)}</div>
    </div>
  `;
}

function openMoreDrawer() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <input id="capSearch" type="text" placeholder="Search capabilities (e.g. French, math, privacy, export)..." style="width:100%" />
      <div id="capResults" class="row-actions"></div>
    </div>
  `;
  const renderCaps = (q) => {
    const items = searchCapabilities(q);
    document.getElementById('capResults').innerHTML = items.map((a) => `<span class="badge badge-ok">${escapeHtml(a.label)} (${a.category})</span>`).join('');
  };
  document.getElementById('capSearch').addEventListener('input', (e) => renderCaps(e.target.value));
  renderCaps('');
}

function openPrivacyDashboard() {
  book.setWindowState('expanded');
  renderWindowChrome();
  rwCanvas.innerHTML = `
    <div class="card">
      <strong>Privacy &amp; Trust Dashboard</strong>
      <p style="font-size:13px;color:var(--muted)">Mode: <code>${privacyState.mode}</code> • Telemetry Opt-In: <code>${privacyState.telemetryOptIn}</code> • Raw text logging: <strong>NEVER</strong></p>
      <div class="row-actions">
        <button id="clearVaultBtn" class="btn-small">Clear Clipboard Vault</button>
      </div>
    </div>
  `;
  document.getElementById('clearVaultBtn')?.addEventListener('click', () => {
    vault.clearAll();
    openPrivacyDashboard();
  });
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

function renderSuggestions() {
  if (suggestionsCollapsed) {
    suggestionChips.innerHTML = '<span style="font-size:12px;color:var(--muted)">Suggestions collapsed</span>';
    return;
  }
  const policy = getPolicy();
  if (policy.restrictedMode) {
    suggestionChips.innerHTML = '<span style="font-size:12px;color:var(--danger)">Suggestions disabled in password field</span>';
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

  keyboardKeys.querySelectorAll('.key').forEach((btn) => {
    btn.addEventListener('click', () => handleKeyPress(btn.dataset.key));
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

// Wire controls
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
document.getElementById('toggleSuggestionsBtn').addEventListener('click', () => {
  suggestionsCollapsed = !suggestionsCollapsed;
  renderSuggestions();
});

document.getElementById('followupSendBtn').addEventListener('click', () => {
  const q = followupInput.value.trim();
  if (!q) return;
  followupInput.value = '';
  book.addMessage({ role: 'user', content: q });
  let reply;
  try {
    const res = q.includes('=') ? solveLinearEquation(q) : evaluateExpression(q);
    reply = res.solution !== undefined ? `x = ${res.solution}\n${res.steps.join('\n')}` : `${res.value}\n${res.steps.join('\n')}`;
  } catch {
    reply = `Local Omni Assistant received: "${q}". (Offline mode active — use Select, Translate, Calc, or Vault tools for deterministic actions.)`;
  }
  book.addMessage({ role: 'assistant', content: reply });
  renderWelcome();
});

document.querySelectorAll('.dock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tool = btn.dataset.tool;
    if (tool === 'select') openSelectTool();
    else if (tool === 'calculator') openCalculatorTool();
    else if (tool === 'translate') openTranslateTool();
    else if (tool === 'clipboard') openVaultTool();
    else if (tool === 'dictionary') openDictionaryTool();
    else if (tool === 'skills') openSkillsTool();
    else if (tool === 'more') openMoreDrawer();
    else if (tool === 'undo') {
      const u = undoMgr.undo();
      if (u) hostInput.value = u.restoredText;
    }
  });
});

updatePolicyUI();
renderWelcome();
