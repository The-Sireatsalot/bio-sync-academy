# Bio-Sync Academy AI provider configuration

All AI provider credentials are server-side. Do not expose these variables in
the frontend, send them to the browser, or include provider responses in
persisted conversation metadata.

## Text generation: Replit-managed OpenAI

The API server uses Replit AI Integrations' OpenAI-compatible endpoint for MAIA chat,
pathway lessons and quizzes, extra practice, NCLEX generation and breakdowns,
medication math variations, drug facts, uploaded-file transcription, and
nursing-news summaries.

Required:

- `AI_INTEGRATIONS_OPENAI_API_KEY` — provisioned automatically by Replit AI Integrations.
- `AI_INTEGRATIONS_OPENAI_BASE_URL` — provisioned automatically by Replit AI Integrations.

The shared text model identifier is `gpt-5.6-luna`. Call sites must import the
shared model constant instead of hard-coding the model name.

## Image generation: Recraft V4.1

Explicit MAIA illustration requests use Recraft's raster generation endpoint.
The adapter downloads Recraft's short-lived image URL on the server and returns
only the existing bounded raster data-URL contract to the client.

Required:

- `RECRAFT_API_TOKEN` (or `RECRAFT_API_KEY`) — the server-side Recraft token.

Optional:

- `RECRAFT_BASE_URL` — defaults to `https://external.api.recraft.ai`.

The raster model identifier is `recraftv4_1`. Provider URLs, tokens, and raw
provider errors are never returned to the browser or persisted in chat history.

## Operational checks

- Missing text credentials should produce the existing deterministic feature
  fallbacks or MAIA safe errors, not a server-start crash.
- An OpenAI timeout, malformed JSON, or provider error should be visible only
  in server logs and should preserve the feature's existing validation/fallback.
- A Recraft timeout, failed image download, or disconnect cancellation should
  preserve MAIA's retryable safe error behavior.
- After changing provider configuration, run the API typecheck and the focused
  provider, MAIA, pathway, extra-practice, file-generation, and nursing-news
  tests.