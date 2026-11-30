---
name: Extra practice (flashcards + quiz) add-on for pathways
description: How AI-generated per-pathway extra practice content is modeled and surfaced, for future related work
---

Extra practice items reuse the existing `reviewItems` SRS table rather than a new table, tagged via a nullable `pathwayId` FK column. `refId` is namespaced as `xp_${pathwayId}_fc_${stamp}_${i}` / `xp_${pathwayId}_q_${stamp}_${i}` so items are unique and can be graded later through the existing `POST /review/grade` (kind+refId+userId lookup) without any new grading endpoint.

**Why:** avoids duplicating SRS scheduling logic and keeps extra-practice items automatically part of the user's existing spaced-repetition review queue.

**How to apply:** any future "AI-generated study content tied to a pathway" feature should follow the same pattern — add a nullable FK column to `reviewItems` (or a similarly-scoped table) rather than inventing a parallel review/grading system. Generation endpoint lives at `artifacts/api-server/src/routes/extraPractice.ts` with a deterministic template fallback (`buildFallbackExtraPractice`) used when the AI call is unavailable/fails/times out, so the feature never hard-fails for users.

Frontend: `useExtraPractice(pathwayId)` hook (React Query) + shared `ExtraPracticeDrill` component are used identically in both the pathway player (inside) and the pathway list cards (outside) — confirms the "usable both inside and outside" requirement pattern for future add-ons: build one hook + one presentational drill component, mount it in both surfaces.
