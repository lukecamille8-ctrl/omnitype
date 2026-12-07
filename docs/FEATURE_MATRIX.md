# OmniType Master Feature Traceability Matrix

Status legend: `tested` | `implemented` | `in_progress` | `not_started` | `blocked` | `deferred`

## 1. Keyboard Core
| Requirement | Status | Location / Notes |
|---|---|---|
| Native Android keyboard (`InputMethodService`) | `implemented` | `apps/android-ime/.../OmniInputMethodService.kt` |
| Native iOS keyboard (`UIInputViewController`) | `blocked` | Requires macOS + Xcode |
| Two-layer Suggestions + Omni Dock | `tested` (core) / `implemented` (web, android) | `apps/web/index.html`, `apps/android-ime/.../keyboard_view.xml` |
| Independent Suggestions collapse | `implemented` | `apps/web/app.js` |
| Pinned stable actions + unpinned contextual | `implemented` | `apps/web/index.html` |
| Searchable More drawer (related capability search) | `tested` | `core/ts/src/actions.mjs` (`searchCapabilities`) |
| Autocorrect modes + Correction Lock | `tested` | `core/ts/src/typing_engine.mjs` |
| Field type adaptation & Password-safe restricted mode | `tested` | `core/ts/src/context.mjs`, `FieldPolicy.kt` |
| Keyboard switch support (`showInputMethodPicker`) | `implemented` | `OmniInputMethodService.kt` |
| Swipe/glide typing | `not_started` | Phase 2 |

## 2. Omni Result Window & Discussion Book
| Requirement | Status | Location / Notes |
|---|---|---|
| Above-keyboard integrated Result Window | `implemented` | `apps/web`, `apps/android-ime` |
| Closed / Peek / Expanded / Focus / Minimized states | `tested` | `core/ts/src/discussion_book.mjs` |
| 4-direction Discussion Book (swipe left/right + arrows) | `tested` | `core/ts/src/discussion_book.mjs` |
| Single fresh-draft invariant (no infinite blank pages) | `tested` | `core/ts/src/discussion_book.mjs` |
| Draft, scroll & state preservation per discussion | `tested` | `core/ts/src/discussion_book.mjs` |

## 3. Omni Select, Editing & Undo
| Requirement | Status | Location / Notes |
|---|---|---|
| Object classification (word, sentence, email, URL, math, code, table) | `tested` | `core/ts/src/objects.mjs` |
| Contextual top-3 action recommendations | `tested` | `core/ts/src/actions.mjs` |
| Word-level diff & Protected Spans warning | `tested` | `core/ts/src/diff_undo.mjs` |
| Exact Omni Undo/Redo transaction stack | `tested` | `core/ts/src/diff_undo.mjs` |

## 4. Translation & Voice
| Requirement | Status | Location / Notes |
|---|---|---|
| Separate source/target buffers + staleness guard | `tested` | `core/ts/src/translate.mjs` |
| Offline phrasebook + glossary protection + RTL flag | `tested` | `core/ts/src/translate.mjs` |
| Android `SpeechRecognizer` + on-device check | `not_started` | Phase 2 |
| iOS keyboard microphone | `blocked` | Apple Open Access prohibits mic in extension; companion app fallback |

## 5. Clipboard & Vault + DOCX Export
| Requirement | Status | Location / Notes |
|---|---|---|
| Scalable Vault (auto-title, retention, pin protection, search) | `tested` | `core/ts/src/clipboard_vault.mjs` |
| Secret detection (API keys, JWTs, cards) | `tested` | `core/ts/src/clipboard_vault.mjs` |
| Stack deduplication & compilation | `tested` | `core/ts/src/clipboard_vault.mjs` |
| Local genuine OOXML `.docx` generator (Unicode + RTL) | `tested` | `core/ts/src/docx.mjs` (validated with Python `zipfile.testzip()`) |

## 6. Math, Skills & Privacy
| Requirement | Status | Location / Notes |
|---|---|---|
| Deterministic math parser, linear solver & unit converter | `tested` | `core/ts/src/math.mjs` |
| Declarative Skill manifest validator & executor | `tested` | `core/ts/src/skills.mjs`, `skills/built-in/` |
| Telemetry scrubber & Privacy Dashboard | `tested` | `core/ts/src/privacy.mjs`, `apps/web/app.js` |
