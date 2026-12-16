# OmniType

**Type. Think. Do.**  
*One keyboard. A world of possibilities.*

OmniType is a universal input and productivity environment delivered primarily through a keyboard. It combines a fast, offline-first native keyboard with a two-layer above-keybar (**Typing Suggestions** + **Omni Dock**) and a unified, adaptive **Omni Result Window** directly above the keys.

## Interface preview

![OmniType browser simulator with the host text field, Result Window, tool dock, and keyboard](docs/omnitype-preview.png)

## Repository Structure

```text
/apps
  /android-ime       Kotlin InputMethodService + Companion App (Android SDK 35)
  /web               Interactive OmniType Keyboard + Result Window Web Simulator
  /sync-server       Optional ciphertext-only snapshot relay
/core
  /schemas           JSON Schemas for Discussion, ActionRequest, Transaction, Clip, SkillManifest
  /ts                Shared deterministic Omni Runtime (Context, Object, Intent, Action, Math/Units,
                     Clipboard/Vault, Diff/Undo, DiscussionBook, DOCX OOXML, Privacy, Skills)
/skills
  /built-in          Built-in declarative Skill manifests
/docs
  PRODUCT_SPEC.md
  ARCHITECTURE.md
  PLATFORM_LIMITATIONS.md
  PRIVACY_DATA_MAP.md
  ROADMAP.md
  FEATURE_MATRIX.md
  /DECISIONS         Architecture Decision Records (ADRs)
```

## Quick Start

### 1. Run Core Runtime & Tests (Node.js 24+)

```bash
cd core/ts
node --test
```

### 2. Launch Interactive Web Simulator

```bash
cd apps/web
node server.mjs
```
Then open `http://localhost:4173` in your browser to test the full OmniType keyboard, two-layer Suggestions + Omni Dock, 4-direction Discussion Book Result Window, Omni Select, Omni Translate, Omni Clipboard & Vault, Calculator/Unit Converter, DOCX export, Skills, and Privacy Dashboard.

### 3. Android IME & Companion App

Located in `apps/android-ime`. Requires JDK 21+ and Android SDK (`ANDROID_HOME` / `local.properties`). The **Mic** tool opens a dedicated voice screen. It asks for microphone permission only after the user taps Mic, requires Android 12+ with an on-device speech recognizer and language pack, shows a live transcript and waveform, and waits for a confirmation before insertion or executing an explicitly selected allowlisted keyboard command. Audio and transcripts are not saved, and the native path does not fall back to a network recognizer.

### 4. Optional encrypted sync relay

See [`apps/sync-server/README.md`](apps/sync-server/README.md) to run the self-hosted ciphertext-only snapshot relay. The Web simulator exposes explicit encrypt/upload, download/restore, delete, merge review, passphrase-encrypted recovery-key backup/restore, full local-data export/wipe, and optional session-only scheduling actions in **Privacy**. It does not persist the sync token, recovery key, or backup passphrase. Production identity, persistent background scheduling, and hosted deployment are not implemented.

## Core Non-Negotiable Principles

1. **Typing first:** Basic typing works offline, without an account, and never depends on AI/network.
2. **Local first:** Deterministic and on-device operations precede cloud operations.
3. **User control & reversibility:** No silent rewrites or auto-sends; every Omni transformation has an exact Undo/Redo transaction.
4. **Omni Result Window is central:** All visual Omni output renders inline above the keyboard.
5. **Privacy by default:** Password/secure fields trigger restricted mode; raw keystrokes, prompts, and clipboard bodies are never logged in telemetry.
