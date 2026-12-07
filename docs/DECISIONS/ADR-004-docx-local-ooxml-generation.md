# ADR-004: Local Genuine OOXML (.docx) Generation

- **Status:** Accepted
- **Date:** 2026-12-07
- **Context:** Section 8 requires exporting single clips, multiple clips, or collections to genuine `.docx` packages locally without sending private clip content to a server.
- **Decision:** Implement a pure local ZIP (Store/Deflate-compatible) + OOXML WordprocessingML generator (`core/ts/src/docx.ts` and Kotlin equivalent) producing valid `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, and `word/styles.xml` with XML escaping, Unicode, RTL `w:bidi` support, headings, metadata, and tables.
