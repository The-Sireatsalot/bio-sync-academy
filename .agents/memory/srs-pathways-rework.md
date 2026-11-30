---
name: SRS + Duolingo-style pathways rework
description: How spaced repetition (SM-2) and the stepping-stone pathway player were wired end to end in Bio-Sync Academy.
---

## Pathway generation
- `POST /api/generation/pathway` accepts `fileIds` OR `prompt` (mutually usable together for future combined flows) — frontend `AddContentModal` in `PathwaysPage.tsx` toggles between the two modes rather than always requiring a file.
- `api.files.upload` takes a `File[]` array (field name `files`, multipart) even for single-file flows, and returns `{ files: [...] }` — not a single `{ file }` object. Grep for `files.ts` route response shape before assuming a different contract.
- Generation is async: client polls `GET /api/generation/:id/status` until `status === "ready"` (with `pathwayId`) or `"error"`.

## SM-2 review queue
- `POST /api/review/grade` is the single write path for both flashcards and missed quiz/NCLEX questions (`kind: "flashcard" | "question"`), keyed by `refId` (stable id you choose, e.g. `${deckId}_${cardIndex}`). It upserts a `reviewItems` row and reschedules via SM-2.
- `GET /api/review/due` / `GET /api/review/summary` are the read paths for the due-queue UI and the banner/streak widget respectively.
- Flashcard grading in `FlashcardsPage.tsx` is fire-and-forget (try/catch, no UI blocking) so a slow/failed SRS sync never breaks the local study flow — only syncs when `isAuthenticated`.
- A freshly graded item won't show up in `/review` immediately after a "good" grade — SM-2 schedules it days out, so "All caught up!" right after grading is expected behavior, not a bug.

**Why:** decouples local card-flipping UX from server round-trips, and keeps a single grading endpoint shared across flashcards + missed-question review instead of separate code paths per content type.

## Server-side progression enforcement
- `computeUnlockState(pathway, progressRows)` (in `pathwayDb.ts`) is the single source of truth for which modules are unlocked and which steps are completed — both the GET progress route and the POST progress route call it, so the UI's lock state and the server's write-time enforcement can never drift apart.
- `POST /pathways/:id/progress/:stepId` re-derives unlock state server-side and 403s if the step's module isn't unlocked yet, or if earlier steps in the same module aren't completed — never trust a client-sent "this module is unlocked" flag.

**Why:** code review caught that the first pass only enforced locking visually (client-side); a client could POST progress for any step directly. Enforcement must be re-derived from stored progress rows on every write, not cached/trusted from the request.

## Auth: getAuthUserId, not session-only checks
Every authenticated route in this project must resolve the user via a shared `getAuthUserId(req)` helper (in `artifacts/api-server/src/lib/auth.ts`) that checks Clerk's `getAuth(req).userId` first and falls back to `req.session?.user` for Dev Login. A local per-file `getUser()`/`getUserId()` that only reads `req.session?.user` will silently 401 every real Clerk-signed-in user while appearing to work fine under Dev Login testing.

**Why:** several new route files (pathways, review, preferences, generation, files) were written with a copy-pasted session-only helper predating Clerk integration. It passed manual dev-login testing but broke for real users. `affiliates.ts` already had the correct Clerk-first pattern — grep for `getAuthUserId` usage there before writing a new auth check in any new route file.

**How to apply:** when adding a new authenticated route, import `getAuthUserId` from `../lib/auth` — never write a new local session-only auth helper.

## Ownership checks on GET, not just POST/PUT
Filtering a *list* endpoint by ownership does not automatically protect the corresponding *detail* endpoint — `GET /pathways` correctly filtered out other users' `ai-generated` pathways, but `GET /pathways/:id` had no equivalent check and would return any pathway by id (IDOR).

**Why:** it's easy to add an ownership filter to a list query and assume the detail route is "covered" because the id would never be surfaced in the UI — but a knowable/guessable/shared id bypasses that assumption entirely.

**How to apply:** whenever a resource has an owner-scoped list route, audit its matching `:id` detail route (and any other route addressable by that id) for the same ownership check.

## Deferred features under repeated automated review pressure
When a user has explicitly and knowingly deferred a piece of scope (e.g. "skip real email, in-app only for now"), automated code review may still flag it as a gap on every pass. Re-ask the user once if blocked on completion; if they reaffirm the deferral, keep it deferred and don't re-implement it just to satisfy review — the user's explicit decision takes precedence over review's checklist.

## Idempotent seed data doesn't update on redeploy
Bio-Sync Academy's official demo pathway is seeded via an `insertPathway()` that's a no-op if the pathway id already exists in the DB. Editing the seed constant in code does nothing for existing dev/prod databases — the row was already inserted on a prior run.

**Why:** idempotent-by-id seeding is the right call to avoid duplicate inserts on every server restart, but it silently means "edit the seed, restart the server" does NOT propagate to already-seeded environments.

**How to apply:** whenever you change hardcoded seed/demo content for a pathway (or similar idempotent-seeded resource), delete the existing rows for that id (cascade through child tables) via the database skill, then restart the server so it reseeds — verify via a follow-up API call, don't assume the edit took effect.

## Toggles for entirely no-op backends mislead users
If a feature toggle only controls a backend action that's an intentional no-op (e.g. email reminders when email delivery was never wired), showing the toggle promises functionality that doesn't exist. Remove the toggle from the UI rather than leaving it as a non-functional control, and decouple any other UI (e.g. an in-app banner) that was gated behind that preference so it doesn't silently stop working once the toggle is gone.
