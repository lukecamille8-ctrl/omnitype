# Privacy Data-Flow Inventory

## 1. Privacy Modes

- **Offline / Local Mode:** All typing, autocorrect, math, unit conversion, local dictionary, clipboard vault, DOCX export, and deterministic rewriting run strictly on-device. Zero network calls.
- **Private Mode:** Cloud processing disabled; current discussion not retained after close.
- **Cloud-Assisted Mode:** Only user-initiated requests with explicit disclosure send minimized query/selection text to the selected provider.
- **Sensitive-Field Mode (Password / OTP / Credit Card):** Automatically triggered by `EditorInfo` / `UITextInputTraits.isSecureTextEntry`. Disables cloud AI, translation, clipboard capture, learned personalization, and telemetry.

## 2. Data Classification & Telemetry Rules

| Data Category | Examples | Storage | Telemetry Allowed? | Cloud Transmission? |
|---|---|---|---|---|
| **Highly Sensitive / Credential** | Passwords, PINs, OTPs, private keys | Never stored by Omni | **NEVER** | **NEVER** |
| **Sensitive** | Financial, health, personal IDs, flagged clips | Encrypted Vault (local) | **NEVER** | Explicit user confirmation + warning only |
| **Personal** | Saved clips, notes, discussions, tasks, personal dictionary | Local SQLite/Vault (optional E2EE sync) | **NEVER** (no raw text) | Only when user invokes cloud tool/sync |
| **Operational Metrics** | Crash stack (scrubbed), latency ms, feature count | Local / opt-in aggregate | Yes (scrubbed, opt-out available) | Aggregate only |
| **Voice session** | Live microphone frames and partial/final transcript during an explicit dictation session | In memory only; transcript is committed only after user presses Insert | **NEVER** | Native Android uses the on-device recognizer only; no network-recognizer fallback |
| **Encrypted sync snapshot** | User-selected serialized app data, encrypted client-side with a 256-bit recovery key | Ciphertext only on the relay; recovery key remains with the user | **NEVER** | Relay receives ciphertext over HTTPS and cannot decrypt it; user initiates upload/download/delete |
| **Recovery-key backup** | Recovery key encrypted with a user passphrase using PBKDF2 + AES-GCM | User-downloaded JSON file only; passphrase is never stored | **NEVER** | **NEVER**; backup is local/exported only |

The Web Privacy panel also provides a user-initiated export of the full local snapshot and a confirmed wipe of local draft, clips, discussions, notes, flashcards, tasks and personal Skills. Wiping local data does not delete remote ciphertext; remote deletion remains a separate explicit action.
