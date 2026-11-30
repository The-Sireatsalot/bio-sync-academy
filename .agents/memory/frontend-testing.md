---
name: Frontend testing (bio-sync-academy)
description: How the React frontend runs component/integration tests with Vitest + Testing Library.
---

# Frontend testing setup

The `@workspace/bio-sync-academy` artifact has a Vitest + React Testing Library
setup (jsdom env). Run with `pnpm --filter @workspace/bio-sync-academy test`.

- Config: `vitest.config.ts` (separate from `vite.config.ts`, which throws unless
  `PORT`/`BASE_PATH` are set — never reuse it for tests).
- Setup: `src/test/setup.ts` — imports jest-dom matchers, calls `cleanup()`, and
  **stubs `Element.prototype.scrollIntoView`** because jsdom does not implement it
  and MAIA components call it in effects (tests throw without the stub).
- Test files: `src/**/*.test.tsx`. tsconfig excludes only `**/*.test.ts` (not
  `.tsx`), so `.test.tsx` files ARE typechecked by `pnpm typecheck`.

**Why:** No test infra existed before; MAIA's floating-window/context refactor
had regressed once at runtime ("useMaia must be used within a MaiaProvider").

**How to apply:** Mock the API layer by its relative specifier as imported by the
unit under test (e.g. `vi.mock("../lib/api", ...)`); MaiaContext.send streams SSE
via `response.body.getReader()`, so stub a reader yielding
`data: {"content":"..."}\n\ndata: [DONE]\n\n`. Components using `useMaia` /
react-router need `MaiaProvider` + `MemoryRouter` wrappers.
