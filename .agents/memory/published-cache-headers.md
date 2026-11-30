---
name: Published static cache headers
description: Replit static deployment cache-header behavior and the republish requirement
---

Replit static deployment response headers are configured in the root `.replit` file, not the artifact's Vite config or `artifact.toml`; matching rules can separate navigation HTML from fingerprinted `/assets/*` files.

**Why:** The static service/CDN can retain prerendered HTML long enough to reference asset hashes from an older publication. Rebuilding files alone does not change the CDN behavior.

**How to apply:** Use a revalidation-oriented `Cache-Control` rule for navigation/HTML and a long-lived immutable rule for `/assets/*`. Republish after changing these rules before judging production headers. Verify both the generated Replit URL and every custom domain: an external Cloudflare cache can override origin headers and retain stale HTML after Replit has already removed its old hashed assets.