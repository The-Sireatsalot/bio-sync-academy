---
name: Admin analytics metric semantics
description: Constraints on which tables can honestly back usage analytics and how metrics must be labeled.
---

Rule: analytics cards must only claim what their source table can prove; label state-based metrics explicitly or omit them.

**Why:** Completion code review rejected the Admin Analytics work three times for semantic dishonesty, because several "activity" tables are mutable state, not event logs:
- `messages`/`conversations` have no user column → MAIA reports `uniqueConversations` (uniqueUsers = null).
- `review_items.last_reviewed_at` is mutable and `repetitions` is SM-2 consecutive-success state (resets on "again") → only "items reviewed (latest review)"; never sum(repetitions) as an event total.
- `pathway_step_progress` is one mutable row per user/step; re-submit overwrites `completed_at` → label "(latest completion)"; revisits move buckets, they don't add events.
- `nclex_file_generations` is transient (rows deleted ~1h after completion) → durable generation metrics come from `nclex_generated_questions`.
- NCLEX bank answers (`/nclex/grade-answer`) are not persisted at all → no NCLEX-practice metric exists; the practice card counts scored pathway stones.
- Scored stone types for analytics include drag_drop and case_study (both persist `correct`), i.e. all 7: quiz, checkpoint, true_false, fill_blank, challenge, drag_drop, case_study.
- Community threads are in-memory only → communityPosts = 0 in /admin/stats.

**How to apply:** Before adding any usage metric, check whether the source is append-only; if not, either add a durable event record or label the metric as current state. New API routes must also be added to `src/routes/manifest.ts` + `generate:catalog` or `check:docs` fails.
