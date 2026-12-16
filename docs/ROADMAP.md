# OmniType Delivery Roadmap

- **Phase 0 — Repository & Platform Foundation:** Repo setup, schemas, docs, Android `InputMethodService` shell, `EditorInfo` field adaptation, basic typing, 2-layer Suggestions + Omni Dock, Result Window shell, CI/tests.
- **Phase 1 — Core Omni Experience (Current Focus):**
  - Core TS deterministic runtime (`core/ts`) + unit tests
  - 4-direction Discussion Book Result Window
  - Omni Select + Object Classifier + Diff/Undo transactions + Protected Spans
  - Deterministic Calculator & Unit Converter
  - Omni Clipboard & Vault (retention, pinning, tags, stacks, secret detection, search)
  - Local genuine OOXML `.docx` generator
  - Privacy Dashboard & Telemetry Scrubber
  - Interactive Web Simulator (`apps/web`) + Android IME (`apps/android-ime`)
- **Phase 2 — Multilingual & Voice:** Translation Composer & Preview (buffer separation, staleness guard), glossary protection, Android on-device dictation and confirmed allowlisted voice commands. Remaining: language-specific recognition coverage and iOS companion fallback.
- **Phase 3 — Productivity Suite:** Notes, templates/snippets with dynamic variables, task extraction, research/search cards.
- **Phase 4 — Personal Knowledge & Automation:** Personal Skills builder, declarative Skill runtime, client-side AES-GCM encrypted snapshot sync, confirmed local merge review, and user-enabled session-only scheduling are present. Remaining work is production identity/key recovery, persistent background scheduling, richer field-level conflict resolution, and deployment operations.
- **Phase 5 — Platform Ecosystem:** A no-import, worker-isolated WebAssembly executor is present for locally approved modules. Remaining work is publisher signing/revocation, marketplace UX/review, broader capability grants, enterprise admin/SSO, and iOS native delivery.
