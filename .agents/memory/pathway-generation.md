---
name: File upload + pathway generation
description: How pathway generation from uploaded docs works, and the bounded-AI-pipeline rules that keep it from hanging in production
---

- multer at POST /api/files (multipart, field name "files"); pdf-parse extracts text; fileStore and generatedPathwayStore are named exports shared between routes; template generator needs no AI key; AI path uses gpt-5-mini with JSON response_format.
- **Bounded AI pipeline rule**: any per-chunk AI loop over user-uploaded documents MUST be bounded in all three dimensions or it will churn forever in production on large PDFs: (1) cap total AI calls (merge adjacent chunks, max ~10 units), (2) per-call timeout + capped retries (OpenAI SDK accepts `{ timeout, maxRetries }` as 2nd arg to `create`), (3) overall wall-clock deadline after which remaining units use the non-AI fallback.
  - **Why:** original design made one sequential untimed AI call per 600-word chunk — a large PDF produced 50+ calls ≈ 30 min; users saw endless progress-bar churn in prod. Fixed with merge-to-10-units + concurrency 4 + 60s/call + 180s total budget; 64KB doc now finishes in ~42s.
- **Source-grounded quiz rule:** bind the stem, keyed answer, rationale, and every temporary anchor to one extracted source subject–predicate claim; only neutral connective phrasing may be added.  
  **Why:** unordered word overlap and multi-anchor unions can pair a true effect with the wrong medication or assertion.  
  **How to apply:** fallback questions must reuse these parsed claims (including direct clinical verbs) rather than a narrower sentence template, and normalize nested auxiliary clauses to one grammatical subject–verb phrase; keep anchors and diagnostics generation-only, reject rather than repair recursively, and persist only the established quiz-player fields.
- Frontend polling loops for long-running jobs need their own watchdog (FilesPage aborts to error state after 6 min) — server bounds can still be defeated by a dead server.
- In-memory `generations` map is pruned (1h TTL) on each new generation to avoid unbounded growth.
- Prod debugging tip: status polls returning mostly 304 with rare 200s = job IS progressing but very slowly (ETag only changes when progress changes).
