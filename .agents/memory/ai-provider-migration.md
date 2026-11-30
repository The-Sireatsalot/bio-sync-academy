---
name: AI provider configuration
description: Canonical Replit-managed OpenAI and Recraft identifiers plus the server-only adapter boundary for Bio-Sync AI features.
---

The provider layer uses Replit AI Integrations with `gpt-5.6-luna` for text and Recraft's `recraftv4_1` identifier for MAIA raster illustrations.

**Why:** The direct DeepSeek migration left MAIA unavailable when its separate API key was not configured. Replit-managed OpenAI is already provisioned for this project and removes that external credential dependency.

**How to apply:** Route server-side text generation through the shared managed OpenAI client, import the shared model constant, and use the structured JSON parser where needed. Route explicit MAIA images through the Recraft adapter and preserve the bounded raster data-URL contract.