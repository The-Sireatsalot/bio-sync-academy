---
name: NGN category/type toggle chip UX
description: Interaction pattern for multi-select filter chips (NCLEX categories & NGN question types) that also supports quick single-type isolation.
---

Multi-select toggle chips (used for NCLEX category and NGN question-type filters) use adaptive click semantics, not plain checkbox toggling:

- If exactly one chip is selected and you click that same chip, it's a no-op (stays isolated).
- If exactly one chip is selected and you click a *different* chip, it **swaps** the isolation to the new one.
- If more than one chip is selected and you click an **unselected** chip, it **adds** to the selection (normal multi-select).
- If more than one chip is selected and you click a chip that's **already selected**, it **isolates** down to just that one chip — it must NOT simply remove it and leave the rest active.

**Why:** Two separate bugs came from getting this last case wrong. First, plain additive-only toggling made "practice only type X" require two clicks. Second, a fix that only handled the 1-selected case still had `prev.includes(x) → filter it out` as the branch for "several selected, click an already-selected one" — which removes the clicked chip and leaves everything else active, the opposite of isolate. An e2e test caught this: starting from "all 8 NGN types selected" (the default) and clicking one already-active type chip failed to isolate — the served question was still a random other type. The correct branch for "already selected AND prev.length > 1" is `next = [clickedItem]`, not `prev.filter(...)`.

**How to apply:** Reuse this pattern for any future toggle-chip filter UI (not just NCLEX) where users need both "narrow down to several" and "isolate exactly one" as common actions.
