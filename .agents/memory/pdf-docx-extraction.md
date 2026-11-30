---
name: PDF and DOCX text extraction
description: How pdf-parse v2 and mammoth work in this bundled Express server for extracting text from uploaded files
---

## Rule
Both `pdf-parse` (v2) and `mammoth` must be added to the esbuild `external` array in `build.mjs` — they cannot be bundled. pdf-parse v2 uses pdfjs-dist with complex worker internals that break when bundled with esbuild.

**Why:** pdf-parse v2 changed its API entirely from v1 (`pdfParse(buffer)` → `new PDFParse({ url: filePath })` + `await parser.getText()`). Also its pdfjs-dist dependency does path traversal / worker loading that fails inside an esbuild bundle. mammoth similarly needs to be external to work correctly.

**How to apply:**
- In `build.mjs` `external: [...]` array: include `"pdf-parse"` and `"mammoth"`.
- In `extractText()` in `files.ts`: pdf-parse v2 API is `const { PDFParse } = await import("pdf-parse"); const parser = new PDFParse({ url: absoluteFilePath }); const data = await parser.getText(); return data.text || "";`
- mammoth API: `const mammoth = (await import("mammoth")).default; const result = await mammoth.extractRawText({ path: filePath }); return result.value || "";`
- DOCX MIME types to accept: `application/msword` and `application/vnd.openxmlformats-officedocument.wordprocessingml.document`

## Dependency verification
Verify document-parser upgrades with a valid document and assert extracted text, not just a successful upload response.

**Why:** Uploads can succeed while extraction errors are caught and produce empty text. A security-remediation compatibility check exposed an existing Mammoth/XML-parser MIME incompatibility that corrupt-file upload tests did not detect.

**How to apply:** Keep parser/CLI compatibility checks separate from real document extraction checks; report extraction failures explicitly rather than treating upload acceptance as evidence that parsing works.
