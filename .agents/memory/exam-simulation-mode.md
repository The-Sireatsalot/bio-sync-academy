---
name: NCLEX exam simulation grading design
description: Why exam-mode session progress trusts a client-relayed correctness boolean instead of re-grading server-side.
---

For the timed adaptive exam simulation (`/nclex/exam` routes), the session-advance
endpoint (`POST /nclex/exam/:id/answer`) accepts `{ correct: boolean }` from the
client rather than re-grading a raw structured answer payload itself.

**Why:** The per-question UI already reveals correctness immediately by calling
the existing, independently authoritative `POST /nclex/grade-answer` endpoint
(same one used by normal practice mode) — so the boolean it hands back to the
exam session already came from a real server-side check, just relayed. Rebuilding
a second grading path in the exam route would mean duplicating every per-type
answer shape (multiple-choice, select-all, bow-tie, cloze, drag-drop, trend,
hotspot, case-study) for no real security gain: worst case a tampering client
only inflates their own simulated pass/fail estimate, which matches this app's
threat model explicitly scoping out anti-cheat/proctoring.

**How to apply:** If extending exam-mode scoring (e.g. new adaptive fields,
resumable sessions), keep this trust boundary in mind — it is a deliberate,
documented exception, not an oversight. Don't "fix" it by threading raw answer
payloads through `QuestionRenderer` unless the product requirement changes to
need tamper-proof exam scoring (e.g. real certification), which would be a much
larger change (needs each per-type component to expose its raw answer upward).
