# ADR-003: Privacy-by-Default & Local-First Routing

- **Status:** Accepted
- **Date:** 2026-12-07
- **Context:** Keyboard input routinely includes passwords, financial data, and private messages.
- **Decision:**
  - Ordinary typing has zero network, AI, or account dependencies.
  - Tool Router prioritizes: (1) Deterministic local -> (2) On-device ML -> (3) Platform-native -> (4) Explicit user-authorized cloud.
  - Secure/password fields trigger `restricted` mode: no cloud AI, no clipboard capture, no personalization, no telemetry.
  - Telemetry scrubber strips raw text, prompts, selections, clipboard bodies, and secret patterns before any metric is recorded.
