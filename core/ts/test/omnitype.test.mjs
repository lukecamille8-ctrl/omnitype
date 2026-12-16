import test from 'node:test';
import assert from 'node:assert/strict';
import { getFieldPolicy } from '../src/context.mjs';
import { classifyTextObject } from '../src/objects.mjs';
import { recommendActions, searchCapabilities } from '../src/actions.mjs';
import { evaluateExpression, solveLinearEquation, solveQuadraticEquation, computeStatistics, samplePlotPoints, simplifyFraction, convertUnit, convertCurrencyOffline } from '../src/math.mjs';
import { computeWordDiff, verifyProtectedSpans, UndoRedoManager } from '../src/diff_undo.mjs';
import { DiscussionBook } from '../src/discussion_book.mjs';
import { ClipboardVault, detectSensitiveSecret } from '../src/clipboard_vault.mjs';
import { TranslationComposer, autoDetectLanguage, transliterateToLatin } from '../src/translate.mjs';
import { generateDocx } from '../src/docx.mjs';
import { TypingEngine } from '../src/typing_engine.mjs';
import { scrubTelemetry } from '../src/privacy.mjs';
import { executeSkill } from '../src/skills.mjs';
import { lookupDictionary, applyStyleProfile, runLocalTransform, runCustomInstruction } from '../src/transform.mjs';
import { SnippetManager } from '../src/snippets.mjs';
import { NotesAndStudyStore } from '../src/notes_study.mjs';
import { calculateLoan, splitBill, calculateMargin, dateDifferenceDays } from '../src/utilities.mjs';
import { exportClips } from '../src/exporters.mjs';
import { CAPABILITIES_CATALOG, searchAllCapabilities } from '../src/capabilities_catalog.mjs';
import { convertCase, countTextStats, deduplicateLines, cleanWhitespace, maskSensitivePII, toRomanNumeral, hexToRgb } from '../src/extra_tools.mjs';
import { ModelRegistry, FeedbackManager, formatMeetingMinutes, buildPackingList, lookupChord } from '../src/governance.mjs';
import { extractTasks, tasksToChecklist, LocalTaskStore } from '../src/tasks.mjs';
import { searchKnowledge } from '../src/knowledge_search.mjs';

test('Context Engine: password field triggers restricted mode', () => {
  const policy = getFieldPolicy('password');
  assert.equal(policy.restrictedMode, true);
  assert.equal(policy.allowCloudAI, false);
  assert.equal(policy.allowClipboardCapture, false);
  assert.equal(policy.allowTelemetry, false);

  const rec = recommendActions('sentence', policy);
  assert.equal(rec.top3.length, 0);
  assert.ok(rec.disabledReason);
});

test('Object Engine & Action Search: classifies objects and surfaces related capabilities', () => {
  assert.equal(classifyTextObject('https://example.com?utm_source=x').type, 'url');
  assert.equal(classifyTextObject('2x + 4 = 10').type, 'equation');
  assert.equal(classifyTextObject('$1,250.00').type, 'money');
  assert.equal(classifyTextObject('ephemeral').type, 'word');

  const frenchResults = searchCapabilities('French').map((a) => a.id);
  assert.ok(frenchResults.includes('TRANSLATE'));
  assert.ok(frenchResults.includes('LANGUAGE_LAYOUT'));
  assert.ok(frenchResults.includes('DEFINE'));
});

test('Math Engine: deterministic evaluation, natural math, equations, and unit conversion', () => {
  assert.equal(evaluateExpression('2 + 3 * 4').value, 14);
  assert.equal(evaluateExpression('two root four').value, 4);
  assert.equal(evaluateExpression('15% of 200').value, 30);
  assert.equal(solveLinearEquation('2x + 4 = 10').solution, 3);
  assert.equal(convertUnit(100, 'c', 'f').value, 212);
  assert.equal(convertUnit(5, 'km', 'm').value, 5000);
});

test('Diff & UndoRedoManager: protects spans and supports exact undo/redo', () => {
  const before = 'Pay $500 on 2026-12-31 at https://acme.test';
  const after = 'Pay $400 on 2026-12-31 at https://acme.test';
  const check = verifyProtectedSpans(before, after);
  assert.equal(check.warnings.length, 1);

  const diff = computeWordDiff('hello world', 'hello OmniType world');
  assert.ok(diff.some((d) => d.type === 'added' && d.value === 'OmniType'));

  const mgr = new UndoRedoManager();
  mgr.record({ operationType: 'REWRITE', beforeText: 'teh quick fox', afterText: 'the quick fox' });
  assert.equal(mgr.undo().restoredText, 'teh quick fox');
  assert.equal(mgr.redo().appliedText, 'the quick fox');
});

test('DiscussionBook: 4-direction navigation and single fresh-draft invariant', () => {
  const book = new DiscussionBook();
  // Already on empty fresh draft -> swiping left does NOT create infinite blank pages
  const r1 = book.swipeLeft();
  assert.equal(r1.moved, false);
  assert.equal(r1.atFreshBoundary, true);
  assert.equal(book.discussions.length, 1);

  // Submit prompt -> promotes to real discussion -> swipeLeft creates 1 fresh draft
  book.addMessage({ role: 'user', content: 'Explain quantum tunneling' });
  const r2 = book.swipeLeft();
  assert.equal(r2.moved, true);
  assert.equal(r2.createdFresh, true);
  assert.equal(book.discussions.length, 2);

  // Swipe right returns to prior discussion
  const r3 = book.swipeRight();
  assert.equal(r3.moved, true);
  assert.equal(r3.active.title, 'Explain quantum tunneling');

  // Vertical window states
  assert.equal(book.expandStep(), 'focus');
  assert.equal(book.collapseStep(), 'expanded');
});

test('ClipboardVault: auto-title, pinned protection, expiry, secret detection, and stack compilation', () => {
  const vault = new ClipboardVault({ defaultRetention: '1h' });
  const now = 1_700_000_000_000;

  assert.equal(detectSensitiveSecret('sk_live_1234567890abcdef1234'), true);
  const blocked = vault.saveClip({ content: 'sk_live_1234567890abcdef1234', sourceCaptureMethod: 'active_ime', nowMs: now });
  assert.equal(blocked.saved, false);

  const c1 = vault.saveClip({ content: 'Inflation rose to 3.2% in Q3.', isPinned: true, collection: 'Research', tags: ['econ'], nowMs: now }).clip;
  const c2 = vault.saveClip({ content: 'Temporary note', isPinned: false, retentionPolicy: '1h', nowMs: now }).clip;
  assert.equal(c1.title_method, 'auto_heuristic');

  // Advance 2 hours -> c2 expires to trash, pinned c1 stays intact
  const purged = vault.purgeExpired(now + 2 * 3600 * 1000);
  assert.equal(purged, 1);
  assert.equal(c2.is_trashed, true);
  assert.equal(c1.is_trashed, false);

  const stack = vault.compileStack([c1.clip_id], 'Inflation Stack');
  assert.equal(stack.deduplicatedCount, 1);
});

test('TranslationComposer: separate buffers and stale request rejection', () => {
  const composer = new TranslationComposer({ sourceLang: 'en', targetLang: 'fr' });
  const res = composer.updateSource('Hello');
  assert.equal(res.targetBuffer, 'bonjour');
  // Simulate stale response from requestId 0 arriving late
  const stale = composer.applyTranslationResponse(0, 'OLD_STALE');
  assert.equal(stale.applied, false);
  assert.equal(stale.stale, true);
  assert.equal(composer.targetBuffer, 'bonjour');
});

test('DOCX Generator: creates valid ZIP signature and XML entries locally', () => {
  const bytes = generateDocx({
    title: 'OmniType Export Test',
    clips: [
      { title: 'English Clip', content: 'Hello & welcome <OmniType>', collection: 'Notes', tags: ['demo'] },
      { title: 'Arabic RTL', content: 'مرحبا بكم في أومني تايب', collection: 'RTL', tags: ['ar'] },
    ],
  });
  // ZIP magic bytes PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('[Content_Types].xml'));
  assert.ok(text.includes('word/document.xml'));
  assert.ok(text.includes('<w:bidi/>'));
  assert.ok(text.includes('Hello &amp; welcome &lt;OmniType&gt;'));
});

test('TypingEngine: autocorrect and Correction Lock', () => {
  const engine = new TypingEngine({ mode: 'balanced' });
  const first = engine.commitWord('teh');
  assert.equal(first.autocorrected, true);
  assert.equal(first.output, 'the');

  // User rejects correction -> Correction Lock engages
  engine.restoreRejectedCorrection('teh');
  const second = engine.commitWord('teh');
  assert.equal(second.autocorrected, false);
  assert.equal(second.output, 'teh');
});

test('Privacy Scrubber & Skills Executor', () => {
  const scrubbed = scrubTelemetry({ event: 'action_run', actionId: 'TRANSLATE', rawText: 'SECRET', prompt: 'SECRET', latencyMs: 12 });
  assert.equal(scrubbed.rawText, undefined);
  assert.equal(scrubbed.prompt, undefined);
  assert.equal(scrubbed.latencyMs, 12);

  const manifest = {
    id: 'test.skill',
    name: 'Test',
    version: '1.0.0',
    description: 'Proofread then translate',
    author: 'OmniType',
    license: 'MIT',
    input_types: ['sentence'],
    output_type: 'translation',
    permissions: ['text.read_selection'],
    local_only: true,
    steps: [{ action: 'PROOFREAD' }, { action: 'TRANSLATE', options: { sourceLang: 'en', targetLang: 'fr' } }],
  };
  const blocked = executeSkill(manifest, 'hello', []);
  assert.equal(blocked.status, 'permission_required');

  const ok = executeSkill(manifest, 'hello', ['text.read_selection']);
  assert.equal(ok.status, 'completed');
  assert.equal(ok.output, 'bonjour');
});

test('Snippets, Notes/Flashcards, Finance/Date Utilities, Exporters & 150+ Capabilities Catalog', () => {
  const snips = new SnippetManager();
  const preview = snips.renderPreview('/signature', { name: 'Camille', email: 'c@septante.ai' });
  assert.equal(preview.valid, true);
  assert.ok(preview.rendered.includes('Camille'));

  const store = new NotesAndStudyStore();
  store.addNote({ title: 'Sprint', body: 'Ship Septante v1 dual toolbars', tags: ['v1'] });
  assert.equal(store.searchNotes('Septante').length, 1);
  const fc = store.createFlashcard({ front: 'ephemeral', back: 'short-lived' });
  assert.equal(store.reviewFlashcard(fc.card_id, 5).reviews, 1);

  assert.equal(calculateLoan({ principal: 1200, annualRatePercent: 0, months: 12 }).monthlyPayment, 100);
  assert.equal(splitBill({ total: 100, tipPercent: 20, people: 4 }).perPerson, 30);
  assert.equal(calculateMargin({ cost: 60, price: 100 }).marginPercent, 40);
  assert.equal(dateDifferenceDays('2026-12-01', '2026-12-08').days, 7);

  const md = exportClips('markdown', { title: 'Test', clips: [{ title: 'A', content: 'Body', collection: 'Notes', tags: [] }] });
  assert.ok(md.data.includes('# Test'));
  const csv = exportClips('csv', { title: 'Test', clips: [{ title: 'A', content: 'Body', collection: 'Notes', tags: ['t1'] }] });
  assert.ok(csv.data.includes('title,collection,tags,created_at,content'));

  assert.ok(CAPABILITIES_CATALOG.length >= 220, `Expected >= 220 capabilities, got ${CAPABILITIES_CATALOG.length}`);
  assert.ok(searchAllCapabilities('Septante AI').length >= 1);
});

test('Extra Pain-Point Solvers: case, stats, dedupe, whitespace, PII mask, roman, hex', () => {
  assert.equal(convertCase('hello world', 'title'), 'Hello World');
  assert.equal(convertCase('Hello World', 'slug'), 'hello-world');
  assert.equal(countTextStats('one two three').words, 3);
  assert.equal(deduplicateLines('b\na\nb', true), 'a\nb');
  assert.equal(cleanWhitespace('hi   there\n\n\n\nyo'), 'hi there\n\nyo');
  assert.equal(maskSensitivePII('mail me at a@b.com'), 'mail me at [EMAIL_REDACTED]');
  assert.equal(toRomanNumeral(2026), 'MMXXVI');
  assert.equal(hexToRgb('#3B82F6').css, 'rgb(59, 130, 246)');
});

test('Deep Spec Sweep: quadratic solver, stats, graphing, currency, fractions, units', () => {
  const quad = solveQuadraticEquation('x^2 - 5x + 6 = 0');
  assert.deepEqual(quad.roots.sort(), [2, 3]);

  const stats = computeStatistics([2, 4, 4, 4, 5, 5, 7, 9]);
  assert.equal(stats.mean, 5);
  assert.equal(stats.stdDev, 2);

  const pts = samplePlotPoints('x^2', -2, 2, 5);
  assert.equal(pts.length, 5);
  assert.equal(pts[2].y, 0);

  assert.deepEqual(simplifyFraction(12, 16), { numerator: 3, denominator: 4, decimal: 0.75 });
  assert.equal(convertUnit(36, 'kph', 'mps').value, 10);
  assert.equal(convertCurrencyOffline(100, 'USD', 'EUR').converted, 92);
});

test('Deep Spec Sweep: custom instructions, dictionary, style profile, translation detect & translit', () => {
  const chained = runCustomInstruction('proofread, make shorter, translate to french', 'pls recieve teh report actually');
  assert.ok(chained.stepsApplied.includes('PROOFREAD'));
  assert.ok(chained.stepsApplied.includes('SHORTEN'));
  assert.ok(chained.stepsApplied.includes('TRANSLATE(fr)'));

  const dict = lookupDictionary('write');
  assert.ok(dict.conjugation.past === 'wrote');
  assert.equal(applyStyleProfile('The center color', { regionalSpelling: 'uk' }), 'The centre colour');

  assert.equal(autoDetectLanguage('bonjour merci').lang, 'fr');
  assert.equal(transliterateToLatin('مرحبا'), 'mrhba');
});

test('Deep Spec Sweep: clipboard versioning, compare, smart collections, DOCX TOC, typing promotion & glide', () => {
  const vault = new ClipboardVault();
  const c1 = vault.saveClip({ content: 'Version 1 text', isPinned: true }).clip;
  vault.editClipVersion(c1.clip_id, 'Version 2 text');
  assert.equal(c1.versions.length, 1);
  assert.equal(c1.versions[0].content, 'Version 1 text');

  const c2 = vault.saveClip({ content: 'Version 1 diff' }).clip;
  const diff = vault.compareClips(c1.clip_id, c2.clip_id);
  assert.ok(diff.some((d) => d.type === 'removed' || d.type === 'added'));
  assert.equal(vault.getSmartCollections().pinned, 1);

  const docx = generateDocx({
    title: 'Report',
    clips: [{ title: 'Sec 1', content: 'Hello' }, { title: 'Sec 2', content: 'World' }],
    includeToc: true,
    pageBreaksBetweenClips: true,
    template: 'compact',
  });
  const xmlText = new TextDecoder().decode(docx);
  assert.ok(xmlText.includes('Table of Contents'));
  assert.ok(xmlText.includes('w:pageBreakBefore'));

  const te = new TypingEngine();
  assert.equal(te.recordTermConfirmation('mybrand'), false);
  assert.equal(te.recordTermConfirmation('mybrand'), true);
  assert.ok(te.personalDictionary.has('mybrand'));
  assert.ok(te.decodeGlidePath('septante').includes('Septante'));
});

test('Deep Spec Sweep: model registry, feedback scrubbing, work/travel & chords', () => {
  const reg = new ModelRegistry();
  assert.equal(reg.installModel('septante-pack-fr-en', { wifiConnected: false, wifiOnly: true }).reason, 'wifi_required');
  assert.equal(reg.installModel('septante-pack-fr-en', { wifiConnected: true, freeBytes: 50_000_000 }).installed, true);

  const fb = new FeedbackManager();
  assert.throws(() => fb.submit({ theme: 'typing', summary: 'bug', includeRawText: true }));
  const t = fb.submit({ theme: 'typing', summary: 'Great keyboard', attachDiagnostics: true, diagnostics: { rawText: 'SECRET', latencyMs: 14 } });
  assert.equal(t.diagnostics.rawText, undefined);
  assert.equal(t.diagnostics.latencyMs, 14);

  assert.ok(formatMeetingMinutes('Decided to launch v1.\nWill send notes tomorrow.').includes('- [ ] Will send notes tomorrow.'));
  assert.ok(buildPackingList(3, 'cold').includes('Warm Coat'));
  assert.deepEqual(lookupChord('Cm').notes, ['C', 'Eb', 'G']);
});

test('Local task extraction: preserves explicit owner, due date, status and checklist state', () => {
  const tasks = extractTasks(
    '[x] Alice: send the report by 2026-12-20\nBob: review the invoice tomorrow\nPlease schedule the follow-up next Monday',
    { referenceDate: new Date('2026-12-16T12:00:00Z'), source: 'meeting' },
  );
  assert.equal(tasks.length, 3);
  assert.deepEqual(tasks[0], {
    task_id: 'task_1', action: 'send the report', owner: 'Alice', due_date: '2026-12-20', status: 'completed', source: 'meeting', priority: null, raw_text: '[x] Alice: send the report by 2026-12-20',
  });
  assert.equal(tasks[1].owner, 'Bob');
  assert.equal(tasks[1].due_date, '2026-12-17');
  assert.equal(tasks[2].due_date, '2026-12-21');
  assert.ok(tasksToChecklist(tasks).includes('- [x] send the report — Alice (due 2026-12-20)'));
  const store = new LocalTaskStore();
  const saved = store.add(tasks);
  assert.equal(saved.length, 3);
  assert.equal(store.update(saved[1].task_id, { status: 'completed' }).status, 'completed');
  assert.equal(store.search('Bob').length, 1);
  assert.ok(store.toChecklist().includes('[x] review the invoice'));
});

test('Local knowledge search spans clips, notes, discussions and tasks with provenance', () => {
  const results = searchKnowledge({
    query: 'invoice',
    clips: [{ clip_id: 'c1', title: 'Invoice source', content: 'Invoice total is 500 USD.', created_at: '2026-12-16T10:00:00Z' }],
    notes: [{ note_id: 'n1', title: 'Sprint note', body: 'Review invoice before Friday.', tags: ['finance'] }],
    discussions: [{ discussion_id: 'd1', title: 'Planning', messages: [{ content: 'Discuss invoice approval', role: 'user' }] }],
    tasks: [{ task_id: 't1', action: 'Review invoice', owner: 'Alice', source: 'meeting' }],
  });
  assert.deepEqual(results.map((item) => item.kind).sort(), ['clip', 'discussion', 'note', 'task']);
  assert.ok(results.every((item) => item.privacy_label.includes('local')));
  assert.equal(results.find((item) => item.kind === 'task').provenance, 'meeting');
});
