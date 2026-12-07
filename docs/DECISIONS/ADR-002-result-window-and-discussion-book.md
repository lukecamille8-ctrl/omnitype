# ADR-002: Omni Result Window & 4-Direction Discussion Book

- **Status:** Accepted
- **Date:** 2026-12-07
- **Context:** Section 3 requires every visual Omni output to appear in a unified Result Window above the keyboard with 5 states (`Closed`, `Peek`, `Expanded`, `Focus`, `Minimized`) and 4-direction navigation (Left/Right for discussions, Up/Down on dedicated handle for size).
- **Decision:**
  - Separate gesture zones: (A) top grab handle for vertical resize, (B) content canvas for vertical scroll & interactive controls, (C) keyboard for typing.
  - Enforce the **single fresh-draft invariant**: swiping left past the newest discussion opens one fresh blank discussion; repeated left swipes while blank do not create additional empty records; swiping right returns to the prior discussion.
  - Provide visible button/arrow alternatives for every gesture (accessibility & WCAG 2.2 dragging-movement compliance).
