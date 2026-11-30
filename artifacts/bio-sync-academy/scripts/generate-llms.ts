/**
 * generate-llms.ts
 *
 * Build-time script that reads `config/platform-features.ts` and writes:
 *   - public/llms.txt              (standard llms.txt discovery format)
 *   - public/.well-known/changelog.json  (machine-readable changelog for AI agents)
 *
 * Run automatically as part of `pnpm build`, or manually:
 *   pnpm --filter @workspace/bio-sync-academy exec tsx scripts/generate-llms.ts
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PLATFORM_FEATURES, CHANGELOG } from "../config/platform-features.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "..", "public");
const wellKnownDir = path.join(publicDir, ".well-known");

// Ensure .well-known dir exists
fs.mkdirSync(wellKnownDir, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Generate llms.txt
// ---------------------------------------------------------------------------

const latestChangeDate = CHANGELOG.reduce<string>((latest, entry) => {
  return entry.date > latest ? entry.date : latest;
}, "2024-01-01");

const featureLines = PLATFORM_FEATURES.map(
  (f) => `- [${f.title}](${f.url}): ${f.description}`,
).join("\n");

const llmsTxt = `# Bio-Sync Academy

> An AI-powered nursing education platform that helps nursing students pass the NCLEX and build clinical competence through adaptive practice, intelligent tutoring, and structured study pathways.

Bio-Sync Academy combines a 270-question NCLEX adaptive question bank, Duolingo-style study courses, an AI tutor (MAIA), drug reference tools, medication calculation practice, clinical calculators, spaced-repetition flashcard decks, and a community hub into a single platform for nursing students at all stages.

## Key Sections

${featureLines}

## About the Platform

Bio-Sync Academy is built for pre-licensure nursing students preparing for the NCLEX-RN or NCLEX-PN, as well as practicing nurses seeking continuing education. The platform uses Clerk for authentication — students must create a free account to access NCLEX practice, MAIA AI Tutor, Study Pathways, and Med Math. The platform's AI features are powered by large language models grounded in clinical and pharmacological content. All NCLEX questions are written to NCSBN Next-Generation standards and cover the full range of nursing content areas (safe and effective care, health promotion, psychosocial integrity, physiological integrity).

## Agent Discovery

- API catalog: https://biosyncacademy.com/.well-known/api-catalog
- Changelog feed: https://biosyncacademy.com/.well-known/changelog.json
- Last updated: ${latestChangeDate}

## Preferred Canonical Domain

All public content is available under:
https://biosyncacademy.com/
`;

const llmsPath = path.join(publicDir, "llms.txt");
fs.writeFileSync(llmsPath, llmsTxt, "utf-8");
console.log(`✓ Wrote ${llmsPath}`);

// ---------------------------------------------------------------------------
// 2. Generate .well-known/changelog.json
// ---------------------------------------------------------------------------

const changelogJson = {
  $schema: "https://biosyncacademy.com/schemas/changelog/v1",
  canonical: "https://biosyncacademy.com/llms.txt",
  apiCatalog: "https://biosyncacademy.com/.well-known/api-catalog",
  // Derived from the latest changelog entry date — deterministic across builds.
  // Update config/platform-features.ts to advance this value when new entries ship.
  latestChangeDate: latestChangeDate,
  entries: CHANGELOG.slice().reverse().map((entry) => ({
    version: entry.version,
    date: entry.date,
    summary: entry.summary,
    sections: entry.sections,
  })),
};

const changelogPath = path.join(wellKnownDir, "changelog.json");
fs.writeFileSync(changelogPath, JSON.stringify(changelogJson, null, 2), "utf-8");
console.log(`✓ Wrote ${changelogPath}`);

console.log("✓ llms.txt and changelog.json generation complete.");
