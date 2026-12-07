import test from 'node:test';
import assert from 'node:assert/strict';
import { getFieldPolicy } from '../src/context.mjs';
import { classifyTextObject } from '../src/objects.mjs';
import { recommendActions, searchCapabilities } from '../src/actions.mjs';
import { evaluateExpression, solveLinearEquation, convertUnit } from '../src/math.mjs';
import { computeWordDiff, verifyProtectedSpans, UndoRedoManager } from '../src/diff_undo.mjs';
import { DiscussionBook } from '../src/discussion_book.mjs';
import { ClipboardVault, detectSensitiveSecret } from '../src/clipboard_vault.mjs';
import { TranslationComposer } from '../src/translate.mjs';
import { generateDocx } from '../src/docx.mjs';
import { TypingEngine } from '../src/typing_engine.mjs';
import { scrubTelemetry } from '../src/privacy.mjs';
import { executeSkill } from '../src/skills.mjs';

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
