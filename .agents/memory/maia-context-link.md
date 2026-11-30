---
name: MAIA floating tutor — architectural decisions
description: Durable rules for how MAIA the AI tutor is placed and how page context flows into it
---

# MAIA floating tutor — durable decisions

**MAIA is a floating overlay, never a nav item or a route push.** The bubble toggles an in-place chat popup so students never leave the page they're studying. There is also a full-page "expanded" experience, but the bubble must never navigate there on a normal click.
**Why:** the product intent is quick, non-disruptive tutoring anchored to whatever the student is currently doing (a question, a lesson). Turning it into a page destination breaks that flow — this was an explicit task requirement.

**The popup and the full page share ONE conversation.** They are backed by the same provider state, not separate chat instances.
**Why:** "Expand" must continue the same session, not start over.

**Page context is pull, not push.** A study page advertises a short description of what the student is looking at; MAIA offers a "Use what I'm looking at" action that pulls it in on demand rather than auto-injecting it.
**Why:** avoids polluting every message with context the student didn't ask for, and keeps grounding opt-in.

**Context must survive the popup→full-page transition.** When expanding, carry the unsent draft (or the current page context if there's no draft) across so the expanded page pre-fills it — but do NOT auto-send. The student still presses send.
**How to apply:** the transition uses a `context` query param the full page reads on mount. Any change to expand/prefill behavior must preserve: shared conversation + carried draft/context + no auto-send.
