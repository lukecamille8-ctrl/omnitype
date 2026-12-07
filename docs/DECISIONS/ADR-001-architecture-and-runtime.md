# ADR-001: Architecture & Shared Core Runtime

- **Status:** Accepted
- **Date:** 2026-12-07
- **Context:** The master spec proposes Rust + UniFFI for the shared core, Kotlin `InputMethodService` for Android, and Swift `UIInputViewController` for iOS. On the current Windows build environment, JDK 21, Android SDK 35, Node 24, and Python 3.15 are available; `cargo`/Rust and macOS/Xcode are not installed.
- **Decision:**
  1. Implement the **shared deterministic Omni Runtime** in zero-dependency TypeScript/ESM (`core/ts`) with strict JSON Schemas (`core/schemas`) so it is immediately runnable, unit-testable with `node --test`, and powers the interactive Web Simulator (`apps/web`).
  2. Implement the **native Android IME & Companion App** (`apps/android-ime`) in Kotlin using `InputMethodService` + `InputConnection` + `EditorInfo` adaptation, mirroring the exact same contracts.
  3. Document iOS (`apps/ios-keyboard`) and Rust/UniFFI migration path clearly as blocked on macOS/Xcode and `rustc` toolchain respectively.
- **Consequences:** All deterministic logic (math, unit conversion, object detection, diff/undo, discussion book, clipboard vault, DOCX OOXML, skills, privacy scrubber) is verified with automated tests today without blocking on missing toolchains.
