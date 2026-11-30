---
name: Pathway stone types & metadata
description: The 11 pathway step types, their scoring rules, metadata shape, and how generation emits the new types.
---

## Stone types

11 total: `lesson`, `quiz`, `checkpoint`, `flashcard`, `true_false`, `fill_blank`, `drag_drop`, `case_study`, `mnemonic`, `summary`, `challenge`.

## DB schema

`pathway_steps` has a nullable `jsonb metadata` column. Added via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS metadata jsonb`. Migration is additive/safe for existing rows.

## Scoring (computeUnlockState)

`SCORED_TYPES = ["quiz", "checkpoint", "true_false", "fill_blank", "challenge"]` — count toward module min-score.  
Auto-complete (no answer needed): `lesson`, `flashcard`, `summary`, `mnemonic`, `drag_drop`, `case_study`.

**Why:** Keeps module unlock logic server-authoritative while letting non-scored stones be pedagogically useful without gating progress.

## Player navigation logic

- lesson / flashcard / summary / mnemonic → "Continue" button (handleContinueLesson)
- drag_drop → "Next" unlocks only when `Object.keys(dragMatched).length === pairs.length`
- quiz / checkpoint / true_false / fill_blank / challenge / case_study → "Answer to continue" until `isAnswered`

## Metadata shapes per type

- `flashcard`: `{ back: string }`
- `fill_blank`: `{ answer: string }` (lowercase-trimmed; fuzzy match: actual.includes(expected) or vice versa if length≥3)
- `drag_drop`: `{ pairs: Array<{left,right}>, instructions?: string }`
- `case_study`: `{ questions: Array<{question,options,correct,explanation?}> }`
- `mnemonic`: `{ acronym?: string, letters?: Array<{letter,meaning,example?}> }`
- `challenge`: `{ timeLimit?: number }` (defaults 30s; timer auto-submits wrong at 0)

## AI generation (generation.ts)

MAIA_SYSTEM_PROMPT now requires per-chunk: 2 flashcards, 1 true_false, 1 fill_in_blank (sentence with ___).
buildMAIAPathway inserts them after each lesson step in order: flashcards → true_false → fill_blank.
Key Takeaways step now uses `type: "summary"` (was "lesson").

## How to apply

When adding a new stone type: add to StepType union, STEP_ICONS map, render panel in PathwayPlayerPage, nav footer category. If scored, add to SCORED_TYPES in pathwayDb.ts. If AI-generated, update MAIA_SYSTEM_PROMPT schema + ChunkLesson type + buildMAIAPathway assembly.
