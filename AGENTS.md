# AGENTS.md — OmniType Engineering Contract

This repository implements **OmniType** ("Type. Think. Do.").

## Operating Rules for AI Agents

1. **Inspect before changing:** Check existing modules, tests, and ADRs before modifying architecture.
2. **Typing must always work:** Never introduce synchronous network calls, AI dependencies, or account checks on the ordinary typing path.
3. **Every transformation is reversible:** All Omni text operations must record an `OmniOperationTransaction` with before/after snapshots and protected-span verification.
4. **Protect text by default:** Never log raw keystrokes, prompts, selections, clipboard bodies, audio, or screenshots in telemetry or crash logs. Password/secure fields must disable cloud AI, clipboard capture, and personalization.
5. **Omni Result Window is central:** Visual outputs render in the unified Result Window above the keyboard (`Closed`, `Peek`, `Expanded`, `Focus`, `Minimized`).
6. **Respect platform limits:** Do not use private APIs, silent screen/clipboard/mic scraping, or unsupported iOS keyboard microphone claims.
7. **Validate continuously:** Run `cd core/ts && node --test` and Android/Web checks after changes, and update `docs/FEATURE_MATRIX.md` honestly.
