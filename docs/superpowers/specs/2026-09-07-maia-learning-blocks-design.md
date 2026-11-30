# MAIA Learning Blocks Design

## Goal

Give the floating MAIA window and the full `/maia` page one shared, safe
presentation layer for typed learning blocks. Students should be able to read
structured teaching content, inspect sources, answer inline questions, and
continue the conversation without losing state when they expand the window.

## Contract and boundaries

- Consume the existing `MaiaMessage`, `MaiaBlock`, and `MaiaSourceRef` types.
- Do not change source ingestion, retrieval, prompting, or the server response
  contract.
- Do not add cross-device persistence for block interaction state.
- Treat server-validated blocks as data, but validate again at the presentation
  boundary before rendering.
- Unknown, malformed, dismissed, incomplete, or unavailable content must
  degrade to an accessible fallback card.

## Architecture

Create a shared `MaiaMessageRenderer` presentation component and small
block-specific renderers:

- Safe markdown: headings, paragraphs, emphasis, ordered/unordered lists,
  tables, blockquotes, and fenced code rendered as text.
- Source citations: compact source rows beside the message or block; clicking
  or keyboard activating a row expands file label, page range, section, and
  excerpt when available.
- Quiz: option selection, answer/reasoning reveal, retry, and an optional
  follow-up action.
- Flashcard: front/back reveal, completion/progress state, and optional
  follow-up action.
- Table: captioned, horizontally scrollable table with mobile-safe cell
  wrapping and accessible headers.
- Study plan: ordered steps, focus-minute totals, completion checkboxes, and
  the next recommended action.
- Diagram: responsive node-and-edge flow presentation on wider layouts and a
  readable ordered text fallback for narrow or unsupported layouts.
- Illustration placeholders: descriptive unavailable-resource card.

The renderer will use the existing dark MAIA visual language and accept
callbacks from the provider for explicit follow-up actions. Both surfaces will
pass the same renderer props and retain their existing loading, error, upgrade,
page-context, and expand behavior.

## Interaction semantics

- Reveal, answer, retry, completion, and checklist changes are local UI state
  keyed by message/block ID.
- A follow-up action sends its action text through the normal `send` function,
  creating a regular user message and preserving the existing conversation
  history.
- Block state is not written to localStorage beyond the existing serialized
  message data; refresh persistence remains out of scope for interaction state.
- Buttons use visible labels, keyboard focus, and status text so all learning
  actions work without pointer input.

## Safety and graceful failure

- Render only recognized typed block kinds.
- Never inject raw HTML from markdown or block fields.
- If a typed block fails validation or has unsupported data, show its title or
  kind with a concise “resource unavailable” message and keep the rest of the
  response usable.
- Keep source metadata collapsed by default to avoid overwhelming the lesson,
  while exposing page/section and excerpt on demand.

## Verification

Add focused component tests for:

1. markdown structure and code-safe rendering;
2. citation expansion and keyboard activation;
3. quiz answer, rationale, retry, and follow-up behavior;
4. flashcard reveal and progress;
5. responsive table/checklist and study-plan actions;
6. diagram visual and text fallback;
7. malformed/unknown block fallback;
8. identical block behavior in the floating window and `/maia`;
9. shared state surviving expansion from the floating window.