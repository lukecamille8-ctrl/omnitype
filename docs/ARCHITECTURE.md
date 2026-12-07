# OmniType Technical Architecture

## 1. System Overview

OmniType follows the universal interaction pipeline:

```text
Keyboard / Selection / Voice / Clipboard
  → Omni Runtime (Context → Object → Intent → Action)
  → Tool / Model Router (Deterministic Local → On-Device ML → Platform → Optional Cloud)
  → Omni Result Window (Inline above keys, 5 states, 4-direction Discussion Book)
  → User Action (Insert, Replace, Copy, Save, Share, Export, Undo/Redo)
```

## 2. Two-Layer Above-Keybar + Result Window

- **Layer A — Typing Suggestions:** Next-word, autocorrect candidate (with Correction Lock), personal dictionary, independently collapsible.
- **Layer B — Omni Dock:** Pinned stable actions + unpinned contextual/recent slots + searchable `More` drawer.
- **Omni Result Window:** Resizable inline workspace (`Closed`, `Peek`, `Expanded`, `Focus`, `Minimized`) with 6 conditional regions: Top bar, Context header, Content canvas, Result actions, Follow-up field, Task navigation.
- **4-Direction Discussion Book:**
  - Horizontal swipe / arrow controls: Right = previous discussion, Left = next discussion; swiping Left past newest creates **one** clean fresh discussion (never infinite blank pages).
  - Vertical drag on dedicated top handle: Up = expand, Down = collapse. Content canvas vertical scroll is independent.

## 3. Repository Modules

- `core/schemas/`: JSON Schemas for `Discussion`, `OmniEvent`, `ActionRequest`, `OmniOperationTransaction`, `Clip`, and `SkillManifest`.
- `core/ts/`: Deterministic TypeScript runtime (zero external dependencies, Node 24 test suite) implementing:
  - `context.ts`: Field-type & secure-entry policy engine (`password` restricted mode).
  - `objects.ts`: First-class object classifier (`Word`, `Sentence`, `Paragraph`, `Email`, `URL`, `Address`, `Date`, `Money`, `Equation`, `Code`, `Table`, `Number`).
  - `actions.ts`: Typed action catalog & contextual recommender (top 3 + More).
  - `math.ts`: Deterministic expression parser, scientific math, percentages, and unit conversions (no LLM arithmetic).
  - `diff_undo.ts`: Word-level diff, protected-span guard (names, amounts, dates, URLs), and `OmniOperationTransaction` Undo/Redo stack.
  - `discussion_book.ts`: 4-direction Discussion Book state machine (single fresh draft invariant, per-discussion isolated context, draft/scroll preservation).
  - `clipboard_vault.ts`: Scalable Clip Vault with auto-titling, tags, collections, stacks, retention/expiry, pinned protection, sensitive-secret detection, and FTS-style search.
  - `translate.ts`: Translation composer & preview state machine (separate source/target buffers, request-ID staleness guard, segment stabilization, glossary protection).
  - `docx.ts`: Pure local Office Open XML (`.docx`) ZIP package builder (valid `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, `word/styles.xml`) with Unicode/RTL support.
  - `privacy.ts`: Telemetry scrubber, privacy mode router, and disclosure ledger.
  - `skills.ts`: Declarative Skill manifest validator & sandboxed step executor.
- `apps/android-ime/`: Native Kotlin `InputMethodService` (`OmniInputMethodService`), `EditorInfo` field-type adapter, 2-layer Suggestions + Omni Dock, inline Result Window shell, and Companion App (`MainActivity`) with Settings, Clipboard Vault, and Privacy Dashboard.
- `apps/web/`: Interactive browser simulator & testbed wired directly to `core/ts` so every workflow can be experienced and tested end-to-end.
