/**
 * platform-features.ts
 *
 * SINGLE SOURCE OF TRUTH for every public section of Bio-Sync Academy.
 * Both `llms.txt` and `.well-known/changelog.json` are generated from this
 * file at build time by `scripts/generate-llms.ts`.
 *
 * Adding a new feature:
 *  1. Append a new entry to PLATFORM_FEATURES.
 *  2. Append a new entry to CHANGELOG (a changelog entry can cover one or many features).
 *  3. Run `pnpm --filter @workspace/bio-sync-academy build` (or the generate script directly).
 */

export interface PlatformFeature {
  /** Human-readable section title */
  title: string;
  /** Absolute URL path (e.g. "/nclex") */
  path: string;
  /** Canonical full URL */
  url: string;
  /** One- or two-sentence description for llms.txt */
  description: string;
  /** ISO date string — when this section first shipped */
  addedAt: string;
  /** ISO date string — when this section was last meaningfully updated */
  updatedAt: string;
  /** Whether authenticated access is required */
  requiresAuth: boolean;
}

export interface ChangelogEntry {
  /** Semver-style version label (informational only) */
  version: string;
  /** ISO date string — when this change went live */
  date: string;
  /** One-sentence human-readable summary */
  summary: string;
  /** Affected platform section paths */
  sections: string[];
}

// ---------------------------------------------------------------------------
// Feature manifest
// ---------------------------------------------------------------------------

export const PLATFORM_FEATURES: PlatformFeature[] = [
  {
    title: "Home",
    path: "/",
    url: "https://biosyncacademy.com/",
    description:
      "Platform overview, feature highlights, and sign-up entry point.",
    addedAt: "2024-01-01",
    updatedAt: "2025-01-15",
    requiresAuth: false,
  },
  {
    title: "NCLEX Practice",
    path: "/nclex",
    url: "https://biosyncacademy.com/nclex",
    description:
      "Adaptive 270-question NCLEX bank with category/difficulty filters, rationale explanations, and Next-Generation NCLEX (NGN) question types (bow-tie, extended drag-and-drop, matrix). Free and unlimited for all users.",
    addedAt: "2024-01-01",
    updatedAt: "2025-06-10",
    requiresAuth: true,
  },
  {
    title: "MAIA AI Tutor",
    path: "/maia",
    url: "https://biosyncacademy.com/maia",
    description:
      "On-demand AI nursing tutor available across the platform. Supports General Mode (open Q&A) and Study Mode (grounded in uploaded course materials via RAG). Daily limits vary by subscription tier.",
    addedAt: "2024-03-01",
    updatedAt: "2025-05-20",
    requiresAuth: true,
  },
  {
    title: "Study Pathways / Learn",
    path: "/learn",
    url: "https://biosyncacademy.com/learn",
    description:
      "Structured nursing courses covering cardiovascular pharmacology, therapeutic communication, med-surg fundamentals, and more. Each pathway contains lessons, embedded quizzes, and AI-generated review decks.",
    addedAt: "2024-02-01",
    updatedAt: "2025-04-30",
    requiresAuth: true,
  },
  {
    title: "Med Math Practice",
    path: "/medmathquestions",
    url: "https://biosyncacademy.com/medmathquestions",
    description:
      "Adaptive medication calculation practice with weight-based dosing, unit conversions, IV drip rates, and more. Per-category difficulty adjustment and mastery tracking.",
    addedAt: "2025-06-15",
    updatedAt: "2025-07-01",
    requiresAuth: true,
  },
  {
    title: "Clinical Tools",
    path: "/clinical",
    url: "https://biosyncacademy.com/clinical",
    description:
      "Drug-drug interaction checker (powered by the FDA Drug Label API), weight-based dosing calculator, and clinical scenario generator for practice readiness.",
    addedAt: "2024-04-01",
    updatedAt: "2025-03-10",
    requiresAuth: false,
  },
  {
    title: "Drug Cards",
    path: "/drugs",
    url: "https://biosyncacademy.com/drugs",
    description:
      "Quick-reference drug information cards sourced from the FDA Drug Label database, with real-time search and deduplication.",
    addedAt: "2024-04-01",
    updatedAt: "2025-03-10",
    requiresAuth: false,
  },
  {
    title: "Knowledge Web",
    path: "/knowledge-web",
    url: "https://biosyncacademy.com/knowledge-web",
    description:
      "Interactive graph showing relationships between nursing concepts, medications, body systems, and clinical conditions.",
    addedAt: "2024-05-01",
    updatedAt: "2025-02-01",
    requiresAuth: false,
  },
  {
    title: "Discovery Hub",
    path: "/discovery",
    url: "https://biosyncacademy.com/discovery",
    description:
      "Browse and rate community-generated study pathways. Filter by subject, difficulty, and rating.",
    addedAt: "2024-06-01",
    updatedAt: "2025-04-01",
    requiresAuth: false,
  },
  {
    title: "Community",
    path: "/community",
    url: "https://biosyncacademy.com/community",
    description:
      "Forums, student teams/cohorts, and peer discussion boards for nursing students and educators.",
    addedAt: "2024-07-01",
    updatedAt: "2025-02-15",
    requiresAuth: false,
  },
  {
    title: "Marketplace",
    path: "/marketplace",
    url: "https://biosyncacademy.com/marketplace",
    description:
      "Curated premium study packs and educator-published resources.",
    addedAt: "2024-08-01",
    updatedAt: "2025-01-10",
    requiresAuth: false,
  },
  {
    title: "Blog",
    path: "/blog",
    url: "https://biosyncacademy.com/blog",
    description:
      "Articles on NCLEX strategy, nursing school tips, AI in nursing education, and clinical practice guidance.",
    addedAt: "2024-09-01",
    updatedAt: "2025-07-01",
    requiresAuth: false,
  },
  {
    title: "Pricing",
    path: "/pricing",
    url: "https://biosyncacademy.com/pricing",
    description:
      "Free, Pro ($29.99/mo), Pro Plus ($59.99/mo), and Max ($79.99/mo) plans with detailed tier comparisons.",
    addedAt: "2024-01-01",
    updatedAt: "2025-03-01",
    requiresAuth: false,
  },
  {
    title: "Models",
    path: "/models",
    url: "https://biosyncacademy.com/models",
    description:
      "Public educational anatomical models for schools, clinics and practices. Request a quote by email; orders use an organization's purchase order or written acceptance and are invoiced off-site. For learning only; not for clinical use.",
    addedAt: "2026-11-09",
    updatedAt: "2026-11-09",
    requiresAuth: false,
  },
  {
    title: "Affiliate Program",
    path: "/affiliate",
    url: "https://biosyncacademy.com/affiliate",
    description:
      "Revenue-sharing program for nursing educators, influencers, and student organizations.",
    addedAt: "2024-10-01",
    updatedAt: "2025-02-01",
    requiresAuth: false,
  },
];

// ---------------------------------------------------------------------------
// Changelog
// ---------------------------------------------------------------------------

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.0.0",
    date: "2024-01-01",
    summary:
      "Initial platform launch: NCLEX question bank, Study Pathways, Drug Cards, and Clinical Tools.",
    sections: ["/", "/nclex", "/learn", "/drugs", "/clinical", "/pricing"],
  },
  {
    version: "1.1.0",
    date: "2024-03-01",
    summary: "MAIA AI Tutor launched with General Mode and Study Mode (RAG over uploaded files).",
    sections: ["/maia"],
  },
  {
    version: "1.2.0",
    date: "2024-06-01",
    summary: "Discovery Hub and Community forums opened for peer collaboration.",
    sections: ["/discovery", "/community"],
  },
  {
    version: "1.3.0",
    date: "2025-01-15",
    summary:
      "Next-Generation NCLEX (NGN) engine added: bow-tie, extended drag-and-drop, and matrix question types.",
    sections: ["/nclex"],
  },
  {
    version: "1.4.0",
    date: "2025-05-01",
    summary:
      "Clerk-based authentication introduced. All NCLEX practice, MAIA, and Pathway pages now require sign-in.",
    sections: ["/", "/nclex", "/maia", "/learn"],
  },
  {
    version: "1.5.0",
    date: "2025-06-15",
    summary:
      "Med Math Practice page launched: adaptive medication calculation with per-category mastery tracking.",
    sections: ["/med-math"],
  },
  {
    version: "1.6.0",
    date: "2025-07-01",
    summary:
      "NCLEX exam simulation mode added with timed sessions and real-time scoring.",
    sections: ["/nclex"],
  },
];
