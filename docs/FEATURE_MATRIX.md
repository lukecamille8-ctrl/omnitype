# Septante v1 & Septante AI — Complete Requirement Traceability Matrix (Section 26)

Status legend: `tested` | `implemented` | `not_started` | `blocked` | `deferred`

## Keyboard Core
| Requirement | Status | Location / Notes |
|---|---|---|
| Native Android keyboard (`InputMethodService`) | `implemented` | `apps/android-ime/.../OmniInputMethodService.kt` |
| Native iOS keyboard (`UIInputViewController`) | `blocked` | Requires macOS + Xcode |
| Multilingual layouts & language switch | `implemented` | `apps/web/app.js`, `OmniInputMethodService.kt` |
| Dual independently collapsible toolbars (Toolbar 1 Undo/Edit + Toolbar 2 7 Tools w/ Septante AI center) | `implemented` | `apps/web/index.html`, `apps/android-ime/.../keyboard_view.xml` |
| Configurable Dock density & pinned stable slots | `implemented` | `apps/web/app.js`, `core/ts/src/actions.mjs` |
| Searchable More drawer (related capability search + 226+ catalog) | `tested` | `core/ts/src/actions.mjs`, `core/ts/src/capabilities_catalog.mjs` |
| Autocorrect modes (Off / Suggest / Conservative / Balanced / Aggressive) | `tested` | `core/ts/src/typing_engine.mjs`, `apps/web/index.html` |
| Correction Lock & Undo autocorrect | `tested` | `core/ts/src/typing_engine.mjs` |
| Personal dictionary & repeated-confirmation promotion | `tested` | `core/ts/src/typing_engine.mjs` |
| Touch-freeze suggestion targets | `tested` | `core/ts/src/typing_engine.mjs`, `apps/web/app.js` |
| Optional glide/swipe decoder | `tested` | `core/ts/src/typing_engine.mjs` (`decodeGlidePath`) |
| Long-press accents/superscripts & haptic feedback | `implemented` | `apps/web/app.js`, `OmniInputMethodService.kt` |
| Word/sentence delete, Caps Lock, Double-space period, Cursor movement | `implemented` | `apps/web/app.js`, `core/ts/src/typing_engine.mjs` |
| One-handed left/right, High Contrast, Dyslexia, Reduced Motion | `implemented` | `apps/web/styles.css`, `apps/web/app.js` |
| Field type adaptation (12 types) & Password-safe restricted mode | `tested` | `core/ts/src/context.mjs`, `FieldPolicy.kt` |

## Septante AI Result Window & Discussion Book
| Requirement | Status | Location / Notes |
|---|---|---|
| Above-keyboard integrated Result Window (Closed/Peek/Expanded/Focus/Minimized) | `tested` | `core/ts/src/discussion_book.mjs`, `apps/web` |
| Dedicated vertical resize drag handle & independent content scroll | `implemented` | `apps/web/app.js` |
| 4-direction Discussion Book (swipe left/right + arrows, single fresh-draft invariant) | `tested` | `core/ts/src/discussion_book.mjs` |
| Draft & scroll preservation, context isolation, library (pin/rename/search) | `tested` | `core/ts/src/discussion_book.mjs`, `apps/web/app.js` |

## Editing & Selection (Omni Select)
| Requirement | Status | Location / Notes |
|---|---|---|
| Object classification (word, sentence, paragraph, email, url, address, date, time, money, number, equation, code, table, contact, message) | `tested` | `core/ts/src/objects.mjs` |
| Word/Sentence/Paragraph/Email/Code/Table recommendations + Custom Instruction | `tested` | `core/ts/src/actions.mjs`, `core/ts/src/transform.mjs` |
| Word-level diff, Protected Spans (names/numbers/dates/URLs/custom) & Exact Undo/Redo | `tested` | `core/ts/src/diff_undo.mjs` |
| Operation History & Find/Replace | `implemented` | `core/ts/src/diff_undo.mjs`, `apps/web/app.js` |

## Translation & Languages
| Requirement | Status | Location / Notes |
|---|---|---|
| Separate source/target buffers, staleness guard & segment updates | `tested` | `core/ts/src/translate.mjs` |
| Auto-detect, Formality/Tone, Back-translation, Transliteration, RTL | `tested` | `core/ts/src/translate.mjs` |
| Offline Language Pack Registry (Wi-Fi/storage/checksum checks) | `tested` | `core/ts/src/governance.mjs` |

## Voice
| Requirement | Status | Location / Notes |
|---|---|---|
| Explicit mic activation, Pause/Resume/Stop/Cancel, waveform, Dictation vs Command mode | `implemented` | Web simulator and native `VoiceCaptureActivity.kt`; native mode is user-selected |
| Android on-device dictation with explicit mic permission, live partial transcript, review-before-insert | `implemented` | `apps/android-ime/.../VoiceCaptureActivity.kt`; Android 12+, requires an installed on-device language pack |
| Android voice commands with command/dictation separation | `implemented` | Explicit confirmation runs a small allowlist (new line, delete word, undo/redo, select all, cursor left/right); unknown phrases do nothing |
| iOS keyboard extension microphone | `blocked` | Apple Open Access prohibits mic; companion app fallback |

## Clipboard Vault & DOCX/Multi-Format Export
| Requirement | Status | Location / Notes |
|---|---|---|
| Scalable Vault, Auto-title, Retention, Pinned protection, Secret detection, Trash/Restore | `tested` | `core/ts/src/clipboard_vault.mjs` |
| Clip versioning, Compare diff, Smart collections, Storage quota, Stack compile | `tested` | `core/ts/src/clipboard_vault.mjs` |
| Android SQLite local Vault persistence | `implemented` | `apps/android-ime/.../SeptanteDatabaseHelper.kt` |
| Local genuine OOXML `.docx` (Templates, TOC, Page breaks, Unicode, RTL) | `tested` | `core/ts/src/docx.mjs`, `DocxExporter.kt` |
| TXT / Markdown / HTML / CSV / JSON exports | `tested` | `core/ts/src/exporters.mjs` |

## Dictionary, Math, Work, Media, Skills & Trust
| Requirement | Status | Location / Notes |
|---|---|---|
| Dictionary (IPA, syllables, conjugation, etymology, synonyms, flashcards) & Style Profile | `tested` | `core/ts/src/transform.mjs`, `core/ts/src/notes_study.mjs` |
| Calculator (linear, quadratic, stats, SVG graph plotter, fractions, units, FX, loan, tip, margin, date diff) | `tested` | `core/ts/src/math.mjs`, `core/ts/src/utilities.mjs`, `MathEngine.kt` |
| Snippets (`/signature`, dynamic vars), Notes, Meeting Minutes, Packing List | `tested` | `core/ts/src/snippets.mjs`, `core/ts/src/governance.mjs` |
| Offline task extraction and local task list (owner, explicit due date, status, checklist) | `tested` | `core/ts/src/tasks.mjs`, `apps/web/app.js`, `core/ts/src/transform.mjs` |
| Drawing/Signature Canvas (PNG export) & Music Chord Lookup + Web Audio preview | `tested` (chord) / `implemented` (canvas) | `apps/web/app.js`, `core/ts/src/governance.mjs` |
| Declarative Skills Builder & Validator | `tested` | `core/ts/src/skills.mjs`, `skills/built-in/` |
| Privacy Dashboard, Telemetry Scrubber & Zero-Content Feedback Lifecycle | `tested` | `core/ts/src/privacy.mjs`, `core/ts/src/governance.mjs` |
| User-approved no-import WebAssembly Skill runner with worker timeout, bounded memory, and bounded I/O | `implemented` | `core/ts/src/wasm_skills_node.mjs`; Node runtime only; WASI/host imports are denied |
| Encrypted snapshot client and ciphertext-only self-hosted sync relay | `implemented` | `core/ts/src/e2ee_sync.mjs`, `apps/sync-server/server.mjs`; opt-in API, per-account bearer tokens, ETag conflict guard |
| Passphrase-encrypted recovery-key backup/restore | `tested` | `core/ts/src/e2ee_sync.mjs`, Web Privacy panel; PBKDF2 + AES-GCM, passphrase and key never sent to relay |
| Full local-data export and confirmed browser wipe | `implemented` | `apps/web/app.js`; includes draft, clips, discussions, notes, flashcards, tasks and skills |
| Hosted marketplace and iOS app/keyboard | `deferred` / `blocked` | Marketplace/deployment remain; iOS native build requires macOS + Xcode |
| Signed Skill package verification and publisher-key revocation checks | `implemented` | `core/ts/src/skill_governance.mjs`; verifies Ed25519 signatures over canonical manifest + module digest and rejects revoked/untrusted keys before sandbox admission |
| Cross-device encrypted snapshot merge UI | `implemented` | Web Privacy panel detects stale writes, previews a deterministic ID/timestamp merge, reports same-timestamp conflicts, and requires confirmation before upload |
| User-enabled session-only scheduled encrypted sync | `implemented` | Web Privacy panel offers 15-minute, hourly, and 4-hour intervals; credentials remain in memory and the timer stops when the page session ends |
