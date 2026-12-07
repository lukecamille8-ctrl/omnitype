# ADR-005: Septante v1, Dual Collapsible Toolbars & FlorisBoard Strategy

- **Status:** Accepted
- **Date:** 2026-12-07
- **Decision:**
  1. Name the keyboard **Septante v1** and the embedded intelligence **Septante AI**.
  2. Implement **two independently collapsible toolbars** above the keys:
     - **Toolbar 1 (Top):** Undo, Redo, Precision Cursor Left/Right, Word Delete, Select All, and live Typing Suggestions.
     - **Toolbar 2 (Second):** 7 tools with **Septante AI** centered in the 4th slot (`Translate | Vault | Select | Septante AI | Calc | Voice | 226+ More`).
     - Either toolbar can be collapsed independently while keeping the other visible, or both can be shown/hidden together.
  3. **FlorisBoard Reference/Import Path:** FlorisBoard (`florisboard/florisboard`, Apache-2.0) provides mature Android IME layout/glide/clipboard/theme primitives. Septante v1 keeps a clean, dependency-light native `InputMethodService` today while remaining compatible with importing FlorisBoard's `ime` keyboard layout/gesture engine in Phase 2 without coupling Septante AI's Result Window or privacy boundaries.
