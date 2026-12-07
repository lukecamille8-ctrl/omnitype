# Platform Limitations & Capability Matrix

OmniType honors real OS boundaries without private APIs, silent scraping, or false parity claims.

| Capability | Android (`InputMethodService`) | iOS (`UIInputViewController`) | Web Simulator (`apps/web`) |
|---|---|---|---|
| **Core Keyboard & Field Adaptation** | Supported via `InputMethodService` & `EditorInfo.inputType` | Supported via `UIInputViewController` & `UITextDocumentProxy` (build blocked on Windows; requires macOS/Xcode) | Simulated host fields (plain, email, URL, numeric, password) |
| **Result Window** | Inline `InputView` above keys; adaptive height | Inline `UIInputViewController` height; larger docs route to companion app | Full 5-state & 4-direction Discussion Book |
| **Selection Access** | `InputConnection.getSelectedText()` + `getSurroundingText()` | `UITextDocumentProxy.selectedText` (limited context) | Full selection + paste fallback |
| **Voice / Microphone** | Supported in IME/companion with explicit mic permission & `SpeechRecognizer.isOnDeviceRecognitionAvailable()` check | **Blocked in keyboard extension** (Apple Open Access restriction); supported in companion app & native iOS Dictation fallback | Simulated voice input & command/dictation separation |
| **Clipboard Capture** | Active-IME current-clip check when permitted; internal Vault history; respects Android 13+ `EXTRA_IS_SENSITIVE` | User-initiated `UIPasteControl`, Share Sheet, and companion import only; no silent background capture | Explicit Save/Import/Paste to Vault |
| **Screen Lens** | Requires explicit `MediaProjection` per-session consent (Android 14+) | User-provided screenshot / Share Sheet / companion app only | Simulated image/text OCR input |
| **Local DOCX Export** | Local OOXML generation + Storage Access Framework (`ACTION_CREATE_DOCUMENT`) | Local OOXML generation + `UIActivityViewController` / Files | Local OOXML `.docx` binary download |
