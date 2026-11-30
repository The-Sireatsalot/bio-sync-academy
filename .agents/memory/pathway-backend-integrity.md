---
name: Pathway backend integrity & security patterns
description: How pathway progress scoping, atomic upserts, transactional writes, admin auth, share tokens, and community-stats scoping are implemented for artifacts/api-server pathways.
---

## Progress uniqueness must be scoped to (user, pathway, step), not (user, step)
`pathway_steps.id` is a global primary key today, but step IDs are generated per-pathway
(`s_${Date.now()}_${random}` in generation.ts) and are only *intended* to be unique within
a pathway. `pathway_step_progress` now has `unique(userId, pathwayId, stepId)` (was
`unique(userId, stepId)`), and every progress read/write query filters by pathwayId too.

**Why:** a `(user, step)`-only key lets progress on one pathway's step bleed into a
same-id step on another pathway — silent cross-pathway data corruption.
**How to apply:** any new progress/attempt table keyed by a locally-scoped id (step,
question, module) must include the parent id in its uniqueness constraint and in every
lookup — never assume child ids are globally unique just because the DB currently
enforces a PK on them.

## Progress writes are a single atomic upsert
`POST /pathways/:id/progress/:stepId` uses `db.insert(...).onConflictDoUpdate({ target:
[userId, pathwayId, stepId], ... })` instead of select-then-insert/update. Verified race
safety by firing concurrent requests for the same step and confirming exactly one row.

## Admin auth is centralized in `artifacts/api-server/src/lib/admin.ts`
`ADMIN_EMAILS` + `isAdmin(req)` (session-first, then Clerk lookup) used to live duplicated
in `routes/admin.ts` and `routes/affiliates.ts`. It's now a shared module imported by both
plus `routes/pathways.ts`'s `/admin/*` stone-editing routes, which previously only checked
"is logged in" — any authenticated user could edit/delete any pathway's content.

**Why:** any route claiming to be admin-only must call the same `isAdmin` check as the
rest of the app, or it's a silent authorization gap.
**How to apply:** new admin-only routes should import `isAdmin` from `lib/admin.ts`
rather than re-deriving admin status.

## Share tokens: crypto-random + race-safe generation
Weak `Date.now()+Math.random()` tokens replaced with `randomBytes(24).toString("base64url")`.
Race-safety comes from a conditional `UPDATE pathways SET share_token = $1 WHERE id = $2
AND share_token IS NULL RETURNING share_token`, falling back to re-reading the existing
token if the conditional update affected 0 rows (another concurrent request won).
Verified with 5 concurrent share requests for the same pathway — all returned the same
token. No `SELECT FOR UPDATE` needed given the unique constraint on `shareToken`.

## Public routes must redact the same fields as private ones
The public `/pathways/shared/:token` route was missing the `sanitizeMedMathMetadata` call
that `/pathways/:id` already applied to med_math step metadata (strips answer,
correctOption, isSeed, and per-step calculation/result — keeps only label/description).
**How to apply:** whenever a "public" mirror of a private endpoint is added, diff its
response shape against the private one line-by-line; redaction logic tends to get added
to only one side.

## community-stats must filter by pathway status
`/pathways/community-stats` aggregates from `pathway_step_progress`/similar tables; it must
join against `pathways` and filter `status IN ('official','community')` to exclude private
`ai-generated` pathway ids from a public, unauthenticated response.
