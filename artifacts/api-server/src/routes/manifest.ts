/**
 * Route Manifest — single source of truth for API discovery documents.
 *
 * When you add a new router to routes/index.ts:
 *   1. Add a matching entry here (routerKey must equal the import name used in index.ts).
 *   2. Run `pnpm --filter @workspace/api-server generate:catalog` to regenerate
 *      `artifacts/bio-sync-academy/public/.well-known/api-catalog`.
 *   3. Update `artifacts/bio-sync-academy/public/llms.txt` if the feature adds a
 *      new user-facing section or changes a key URL.
 *
 * The `check:docs` script (run in CI / pre-commit) will error if any router
 * imported in routes/index.ts is missing from this manifest.
 */

export interface RouteEndpoint {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  description: string;
  auth?: "required" | "optional" | "none";
  /** Retain internal coverage checks without advertising development-only routes. */
  publicDiscovery?: boolean;
}

export interface RouteGroup {
  /** Must match the import variable name used in routes/index.ts (e.g. "nclexRouter"). */
  routerKey: string;
  title: string;
  description: string;
  endpoints: RouteEndpoint[];
  publicDiscovery?: boolean;
}

export const ROUTE_MANIFEST: RouteGroup[] = [
  {
    routerKey: "configRouter",
    title: "Public Configuration",
    description: "Boolean-only public runtime feature configuration.",
    endpoints: [
      { method: "GET", path: "/api/config/features", description: "Returns public feature-availability flags.", auth: "none" },
    ],
  },
  {
    routerKey: "healthRouter",
    title: "Health",
    description: "Liveness probe for load balancers and uptime monitors.",
    endpoints: [
      { method: "GET", path: "/api/healthz", description: "Returns 200 OK when the server is alive.", auth: "none" },
    ],
  },
  {
    routerKey: "authRouter",
    title: "Authentication",
    description: "Session management and current-user resolution (Clerk + dev-login fallback).",
    endpoints: [
      { method: "GET",  path: "/api/auth/me",        description: "Returns the authenticated user's profile.", auth: "optional" },
      { method: "POST", path: "/api/auth/login-dev",  description: "Development-only login bypass (disabled in production).", auth: "none" },
      { method: "POST", path: "/api/auth/logout",     description: "Clears the session cookie.", auth: "none" },
    ],
  },
  {
    routerKey: "accountRecoveryRouter",
    title: "Account Identity Recovery",
    description: "Verified-email account inventory and explicitly confirmed Clerk identity recovery.",
    endpoints: [
      { method: "POST", path: "/api/account-recovery/report", description: "Creates a dry-run inventory of legacy account IDs and user-owned rows for the verified Clerk account.", auth: "required" },
      { method: "POST", path: "/api/account-recovery/confirm", description: "Confirms a reviewed inventory and transactionally reassigns recoverable account data to the current Clerk ID.", auth: "required" },
    ],
  },
  {
    routerKey: "educatorRouter",
    title: "MAIA AI Tutor",
    description: "AI tutoring endpoints powered by Replit-managed OpenAI. Supports general Q&A and study mode (RAG over uploaded files).",
    endpoints: [
      { method: "POST", path: "/api/educator/guest",  description: "Single MAIA response for unauthenticated/guest users.", auth: "none" },
      { method: "POST", path: "/api/educator",        description: "Streaming MAIA response for authenticated users.", auth: "required" },
      { method: "POST", path: "/api/educator/illustration", description: "Explicit, credit-bounded MAIA illustration generation.", auth: "required" },
      { method: "GET",  path: "/api/conversations",   description: "Lists the authenticated user's MAIA conversation history.", auth: "required" },
      { method: "GET",  path: "/api/conversations/:id", description: "Loads one owned MAIA conversation and its renderable messages.", auth: "required" },
      { method: "POST", path: "/api/conversations",   description: "Creates an empty owned MAIA conversation.", auth: "required" },
      { method: "PATCH", path: "/api/conversations/:id", description: "Renames one owned MAIA conversation.", auth: "required" },
      { method: "PATCH", path: "/api/conversations/:id/settings", description: "Persists owned MAIA mode, source, coach, and learning state.", auth: "required" },
      { method: "DELETE", path: "/api/conversations/:id", description: "Deletes one owned MAIA conversation and its messages.", auth: "required" },
    ],
  },
  {
    routerKey: "nclexRouter",
    title: "NCLEX Practice",
    description: "270-question adaptive NCLEX bank, NGN question types, exam simulation, AI generation, and answer grading.",
    endpoints: [
      { method: "GET",  path: "/api/nclex/bank-stats",           description: "Returns category counts and total question count.", auth: "none" },
      { method: "POST", path: "/api/nclex/bank-question",        description: "Draws the next question given filters (category, difficulty, type).", auth: "required" },
      { method: "POST", path: "/api/nclex/grade-answer",         description: "Grades a submitted answer and returns correctness + rationale.", auth: "required" },
      { method: "POST", path: "/api/nclex/rate-question",        description: "Records student star-rating for a question.", auth: "required" },
      { method: "POST", path: "/api/nclex/exam/start",           description: "Starts a timed exam simulation session.", auth: "required" },
      { method: "POST", path: "/api/nclex/exam/:id/answer",      description: "Submits an answer for a question within an exam session.", auth: "required" },
      { method: "POST", path: "/api/nclex/generate",             description: "AI-generates NCLEX questions from a topic string.", auth: "required" },
      { method: "POST", path: "/api/nclex/generate/from-file",   description: "AI-generates NCLEX questions from an uploaded file.", auth: "required" },
      { method: "GET",  path: "/api/nclex/generate/:id/status",  description: "Polls generation job status.", auth: "required" },
      { method: "GET",  path: "/api/nclex/generated",            description: "Returns the signed-in student's paginated AI-generated question library.", auth: "required" },
      { method: "GET",  path: "/api/nclex/generated/file-counts", description: "Returns per-file counts of questions generated from uploaded files.", auth: "required" },
      { method: "POST", path: "/api/nclex/breakdown",            description: "Returns an AI-generated topic breakdown for a question.", auth: "required" },
    ],
  },
  {
    routerKey: "drugsRouter",
    title: "Drug Reference",
    description: "Drug information cards sourced from the FDA Drug Label API with in-memory caching.",
    endpoints: [
      { method: "GET", path: "/api/drugs",     description: "Lists and searches drug cards (query param: q).", auth: "none" },
      { method: "GET", path: "/api/drugs/:id", description: "Returns detailed label data for a single drug.", auth: "none" },
    ],
  },
  {
    routerKey: "clinicalRouter",
    title: "Clinical Calculators",
    description: "Weight-based dosing calculator and drug-drug interaction checker.",
    endpoints: [
      { method: "GET",  path: "/api/calculators", description: "Lists available clinical calculators.", auth: "none" },
      { method: "POST", path: "/api/calculate",   description: "Runs a calculator with provided inputs.", auth: "none" },
    ],
  },
  {
    routerKey: "proceduresRouter",
    title: "Clinical Procedures",
    description: "Step-by-step nursing procedure guides.",
    endpoints: [
      { method: "GET", path: "/api/procedures",            description: "Lists all procedure categories.", auth: "none" },
      { method: "GET", path: "/api/procedures/:category",  description: "Returns procedures for a given category.", auth: "none" },
    ],
  },
  {
    routerKey: "communityRouter",
    title: "Community",
    description: "Forum threads, comments, and voting for the student community hub.",
    endpoints: [
      { method: "GET",  path: "/api/community/threads",              description: "Lists all community threads.", auth: "none" },
      { method: "POST", path: "/api/community/threads",              description: "Creates a new thread.", auth: "required" },
      { method: "GET",  path: "/api/community/threads/:id",          description: "Returns a single thread with comments.", auth: "none" },
      { method: "POST", path: "/api/community/threads/:id/comments", description: "Posts a comment on a thread.", auth: "required" },
      { method: "POST", path: "/api/community/threads/:id/vote",     description: "Up/down-votes a thread.", auth: "required" },
    ],
  },
  {
    routerKey: "pathwaysRouter",
    title: "Study Pathways",
    description: "Duolingo-style structured nursing courses with lessons, quizzes, and AI-generated review decks.",
    endpoints: [
      { method: "GET",    path: "/api/pathways",                                           description: "Lists available pathways for the current user.", auth: "optional" },
      { method: "GET",    path: "/api/pathways/community-stats",                           description: "Aggregate completion and rating stats across all pathways.", auth: "none" },
      { method: "GET",    path: "/api/pathways/:id",                                       description: "Returns full pathway content and unlock state.", auth: "optional" },
      { method: "GET",    path: "/api/pathways/:id/progress",                              description: "Returns per-step progress for the authenticated user.", auth: "required" },
      { method: "POST",   path: "/api/pathways/:id/progress/:stepId",                      description: "Records step completion or quiz answer.", auth: "required" },
      { method: "POST",   path: "/api/pathways/:id/share",                                 description: "Generates a shareable link for a pathway.", auth: "required" },
      { method: "POST",   path: "/api/pathways/:id/submit",                                description: "Submits an owner-authored AI pathway for community review; verified creators publish immediately.", auth: "required" },
      { method: "POST",   path: "/api/pathways/:id/grade-med-math/:stepId",                description: "Grades a med_math pathway stone server-side from stored step metadata.", auth: "required" },
      { method: "GET",    path: "/api/pathways/shared/:token",                             description: "Resolves a shared pathway link.", auth: "none" },
      { method: "POST",   path: "/api/pathways/shared/:token/save",                        description: "Clones a shared pathway into the current user's account.", auth: "required" },
      { method: "DELETE", path: "/api/pathways/:id",                                       description: "Deletes a user-owned pathway.", auth: "required" },
      { method: "GET",    path: "/api/admin/pathways-list",                                description: "Admin: lists all pathways.", auth: "required" },
      { method: "POST",   path: "/api/admin/pathways/:pathwayId/modules/:moduleId/stones", description: "Admin: adds stones to a pathway module.", auth: "required" },
      { method: "PUT",    path: "/api/admin/stones/:stepId",                              description: "Admin: updates an existing pathway stone.", auth: "required" },
      { method: "DELETE", path: "/api/admin/stones/:stepId",                              description: "Admin: deletes a pathway stone.", auth: "required" },
    ],
  },
  {
    routerKey: "pricingRouter",
    title: "Pricing",
    description: "Returns tier definitions and feature limits for Free, Pro, Pro Plus, and Max plans.",
    endpoints: [
      { method: "GET", path: "/api/pricing", description: "Returns all subscription tiers with feature comparisons.", auth: "none" },
    ],
  },
  {
    routerKey: "adminRouter",
    title: "Admin",
    description: "Internal admin endpoints for platform stats and user management.",
    endpoints: [
      { method: "GET",   path: "/api/admin/stats",            description: "Returns platform-wide user and usage statistics.", auth: "required" },
      { method: "GET",   path: "/api/admin/analytics",        description: "Admin: per-feature usage analytics — total events, unique users, 7/30-day counts, and 30-day daily buckets for each major platform feature.", auth: "required" },
      { method: "GET",   path: "/api/admin/users",            description: "Lists all users with subscription info.", auth: "required" },
      { method: "PATCH", path: "/api/admin/users/:id/verify", description: "Admin: verifies or unverifies an account for trusted community pathway publishing.", auth: "required" },
      { method: "GET",  path: "/api/admin/content",          description: "Admin: lists AI-generated pathways awaiting community approval.", auth: "required" },
      { method: "PATCH", path: "/api/admin/content/:id",     description: "Admin: approves a pending pathway for Discovery or returns it to its owner.", auth: "required" },
      { method: "GET",   path: "/api/admin/user-activity",    description: "Admin: per-user activity summary — counts across pathway steps, med math, mini quizzes, files, and credit spends, plus last-active timestamp. Ordered by most-recently active; capped at 500 users.", auth: "required" },
      { method: "GET",   path: "/api/admin/user-activity/:userId", description: "Admin: reverse-chronological activity timeline for one user, merged from all activity tables (200 most recent events).", auth: "required" },
      { method: "POST",  path: "/api/admin/sync-user-plan",   description: "Admin: looks up a user by email, derives their correct billing plan from their active Stripe subscription, and syncs it into Clerk publicMetadata.", auth: "required" },
      { method: "POST",  path: "/api/admin/bulk-sync-plans",  description: "Admin: re-syncs Clerk plan and restores missing paid credits for every user with an active or trialing Stripe subscription. Recovers all accounts affected by a webhook gap.", auth: "required" },
      { method: "GET",   path: "/api/admin/clerk-sync-failures", description: "Admin: lists users whose Clerk publicMetadata sync failed after a subscription change (clerkSyncFailedAt IS NOT NULL). Use POST /api/admin/fix-clerk-sync-failure to remediate.", auth: "required" },
      { method: "POST",  path: "/api/admin/fix-clerk-sync-failure", description: "Admin: forces Clerk publicMetadata to the user's current DB plan (or 'free' for cancelled accounts) and clears the clerkSyncFailedAt flag. Safe to call even when the Stripe subscription is cancelled.", auth: "required" },
      { method: "POST",  path: "/api/admin/backfill-invoice-credits", description: "Admin: re-processes missed invoice.payment_succeeded Stripe events since a given cutoff timestamp. Idempotent — idempotency gate is the invoice_credit_grants table (PRIMARY KEY on invoice_id). Supports dry-run preview.", auth: "required" },
      { method: "GET",   path: "/api/admin/settings",          description: "Admin: returns platform toggle settings, including the persisted AI provider kill switch.", auth: "required" },
      { method: "PATCH", path: "/api/admin/settings",          description: "Admin: updates platform toggles and persists the AI provider kill switch.", auth: "required" },
      { method: "GET",   path: "/api/admin/ai-usage",          description: "Admin: reports provider calls, token/image usage, latency, and cost recalculated from current rates for a 7, 30, or 90-day period.", auth: "required" },
    ],
  },
  {
    routerKey: "filesRouter",
    title: "File Uploads",
    description: "Upload and manage course material files used for MAIA Study Mode and NCLEX generation.",
    endpoints: [
      { method: "GET",    path: "/api/files",      description: "Lists files uploaded by the authenticated user.", auth: "required" },
      { method: "POST",   path: "/api/files",      description: "Uploads a new file (PDF, DOCX, TXT, etc.).", auth: "required" },
      { method: "POST",   path: "/api/files/upload-url", description: "Creates a short-lived private object-storage upload URL.", auth: "required" },
      { method: "POST",   path: "/api/files/finalize", description: "Finalizes a direct upload and queues durable background ingestion.", auth: "required" },
      { method: "POST",   path: "/api/files/search", description: "Searches the authenticated user's ready course-library chunks with citations and optional exclusions.", auth: "required" },
      { method: "POST",   path: "/api/files/:id/retry", description: "Retries ingestion for a failed or partially readable source.", auth: "required" },
      { method: "GET",    path: "/api/files/:id/dependencies", description: "Lists generated pathways and NCLEX questions explicitly linked to a file.", auth: "required" },
      { method: "PATCH",  path: "/api/files/:id", description: "Renames an owned library file.", auth: "required" },
      { method: "GET",    path: "/api/files/:id/download", description: "Opens or downloads an owned file through an authenticated route.", auth: "required" },
      { method: "DELETE", path: "/api/files", description: "Bulk-deletes owned files with explicit dependent-content choices.", auth: "required" },
      { method: "DELETE", path: "/api/files/:id",  description: "Deletes an uploaded file.", auth: "required" },
    ],
  },
  {
    routerKey: "generationRouter",
    title: "Pathway Generation",
    description: "AI-powered generation of full structured study pathways from uploaded files or topic prompts.",
    endpoints: [
      { method: "POST", path: "/api/generation/pathway",     description: "Starts an async pathway generation job.", auth: "required" },
      { method: "GET",  path: "/api/generation/:id/status",  description: "Polls job status (pending | running | done | error).", auth: "required" },
      { method: "GET",  path: "/api/generation/:id/result",  description: "Returns the completed pathway once the job is done.", auth: "required" },
    ],
  },
  {
    routerKey: "stripeRouter",
    title: "Subscriptions (Stripe)",
    description: "Stripe-backed subscription management: plan listing, checkout, customer portal, and current subscription status.",
    endpoints: [
      { method: "GET",  path: "/api/stripe/plans",            description: "Returns available Stripe subscription plans.", auth: "none" },
      { method: "POST", path: "/api/stripe/checkout",         description: "Creates a Stripe Checkout session for plan upgrade.", auth: "required" },
      { method: "POST", path: "/api/stripe/portal",           description: "Creates a Stripe Customer Portal session.", auth: "required" },
      { method: "GET",  path: "/api/stripe/subscription",     description: "Returns the current user's subscription status.", auth: "required" },
      { method: "POST", path: "/api/stripe/confirm-checkout", description: "Verifies a completed Stripe Checkout session, grants credits, and syncs the Clerk plan — bridging the gap between checkout completion and webhook delivery. Idempotent.", auth: "required" },
    ],
  },
  {
    routerKey: "modelsRouter",
    title: "Models Shop",
    description: "Public Models information for schools, clinics and practices. Request a quote by email from the Models page; ordering and invoicing take place off-site.",
    endpoints: [
      { method: "GET", path: "/api/models/config", description: "Returns allowlisted public Models information for the quote-by-email page.", auth: "none" },
      { method: "POST", path: "/api/models/checkout", description: "Creates a rate-limited development-only test Checkout Session with free US shipping after validating the displayed catalog and test Price.", auth: "none", publicDiscovery: false },
      { method: "GET", path: "/api/models/checkout-session", description: "Verifies a paid sandbox model session and returns a non-sensitive purchase summary.", auth: "none", publicDiscovery: false },
    ],
  },
  {
    routerKey: "modelInquiriesRouter",
    publicDiscovery: false,
    title: "Models Inquiries",
    description: "Public school quote and different-model requests, with protected administrator review.",
    endpoints: [
      { method: "POST", path: "/api/models/inquiries", description: "Accepts a validated, rate-limited school quote or different-model request and notifies the owner once per new submission.", auth: "none" },
      { method: "GET", path: "/api/admin/model-inquiries", description: "Lists model inquiries for administrators.", auth: "required" },
      { method: "PATCH", path: "/api/admin/model-inquiries/:id", description: "Updates a model inquiry status for administrators.", auth: "required" },
    ],
  },
  {
    routerKey: "modelOrdersAdminRouter",
    publicDiscovery: false,
    title: "Admin Model Orders",
    description: "Development-only sandbox model order management, status updates, tracking, and missed-session recovery.",
    endpoints: [
      { method: "GET", path: "/api/admin/model-orders", description: "Lists recorded sandbox model orders for administrators.", auth: "required" },
      { method: "GET", path: "/api/admin/model-orders/missed", description: "Finds recent paid sandbox model sessions without matching order records.", auth: "required" },
      { method: "POST", path: "/api/admin/model-orders/import", description: "Imports one verified paid sandbox model session using Checkout Session idempotency.", auth: "required" },
      { method: "PATCH", path: "/api/admin/model-orders/:id", description: "Updates a sandbox model order's status or tracking number.", auth: "required" },
    ],
  },
  {
    routerKey: "affiliatesRouter",
    title: "Affiliate Program",
    description: "Revenue-sharing affiliate program for nursing educators, influencers, and student organizations.",
    endpoints: [
      { method: "GET",   path: "/api/referral/track",             description: "Tracks a referral click and sets a referral cookie.", auth: "none" },
      { method: "POST",  path: "/api/affiliates/apply",           description: "Submits an affiliate program application.", auth: "required" },
      { method: "GET",   path: "/api/affiliates/me",              description: "Returns the authenticated user's affiliate profile.", auth: "required" },
      { method: "POST",  path: "/api/affiliates/attribute",       description: "Attributes a conversion to a referral.", auth: "required" },
      { method: "GET",   path: "/api/affiliates",                 description: "Admin: lists all affiliates.", auth: "required" },
      { method: "PATCH", path: "/api/affiliates/:id",             description: "Admin: updates affiliate status or commission rate.", auth: "required" },
      { method: "GET",   path: "/api/affiliates/:id/commissions", description: "Returns commission history for an affiliate.", auth: "required" },
    ],
  },
  {
    routerKey: "reviewRouter",
    title: "Spaced Repetition Review",
    description: "SM-2 spaced-repetition review queue for flashcards and pathway knowledge items.",
    endpoints: [
      { method: "GET",  path: "/api/review/due",     description: "Returns items due for review today.", auth: "required" },
      { method: "GET",  path: "/api/review/summary", description: "Returns review streak and retention stats.", auth: "required" },
      { method: "POST", path: "/api/review/grade",   description: "Records a review grade and schedules the next review.", auth: "required" },
    ],
  },
  {
    routerKey: "preferencesRouter",
    title: "User Preferences",
    description: "Persisted per-user UI and accessibility preferences (theme, voice, language, etc.).",
    endpoints: [
      { method: "GET",  path: "/api/preferences", description: "Returns the current user's preferences.", auth: "required" },
      { method: "POST", path: "/api/preferences", description: "Updates one or more preferences.", auth: "required" },
    ],
  },
  {
    routerKey: "extraPracticeRouter",
    title: "Extra Practice",
    description: "AI-generated flashcard and quiz drills tied to individual study pathways.",
    endpoints: [
      { method: "POST", path: "/api/extra-practice/generate",     description: "Generates a new practice set for a pathway.", auth: "required" },
      { method: "GET",  path: "/api/extra-practice/:pathwayId",   description: "Returns existing practice items for a pathway.", auth: "required" },
      { method: "GET",  path: "/api/extra-practice",              description: "Lists all extra-practice sets for the current user.", auth: "required" },
    ],
  },
  {
    routerKey: "creditsRouter",
    title: "Credits",
    description: "AI action credit balance and transaction history for rate-limited features.",
    endpoints: [
      { method: "GET",  path: "/api/credits/balance",      description: "Returns the current credit balance.", auth: "required" },
      { method: "GET",  path: "/api/credits/transactions", description: "Returns credit transaction history.", auth: "required" },
      { method: "POST", path: "/api/credits/transfer",     description: "Transfers credits between accounts (admin/gifting).", auth: "required" },
      { method: "GET",  path: "/api/credits/entitlement/:feature", description: "Checks whether the authenticated user already owns a named feature entitlement.", auth: "required" },
      { method: "POST", path: "/api/credits/consume",      description: "Deducts a specified number of credits for a named feature unlock (idempotent per reason).", auth: "required" },
      { method: "GET",  path: "/api/credits/rationale/:feature",  description: "Returns the rationale text for a feature unlock only if the authenticated user holds the entitlement.", auth: "required" },
    ],
  },
  {
    routerKey: "drugFactsRouter",
    title: "Drug Facts (AI-Enhanced)",
    description: "Detailed AI-enhanced drug fact sheets combining FDA label data with LLM-generated clinical context.",
    endpoints: [
      { method: "GET",  path: "/api/drug-facts/smart-session",    description: "Returns or creates a smart drug-facts study session.", auth: "required" },
      { method: "POST", path: "/api/drug-facts/generate-ai-only", description: "Generates an AI-only drug fact sheet (no FDA data required).", auth: "required" },
      { method: "GET",  path: "/api/drug-facts/:drugId",          description: "Returns AI-enhanced drug facts for a specific drug.", auth: "required" },
    ],
  },
  {
    routerKey: "medMathRouter",
    title: "Med Math Practice",
    description: "Adaptive medication calculation practice with per-category difficulty adjustment and progress tracking.",
    endpoints: [
      { method: "GET",  path: "/api/med-math/problem",  description: "Returns the next med math problem based on student level.", auth: "required" },
      { method: "POST", path: "/api/med-math/attempt",  description: "Grades a med math answer and records the attempt.", auth: "required" },
      { method: "GET",  path: "/api/med-math/progress", description: "Returns per-category accuracy and mastery stats.", auth: "required" },
    ],
  },
  {
    routerKey: "newsRouter",
    title: "Nursing News",
    description: "Curated nursing/healthcare headlines from reputable sources (ANA, KFF Health News, Nursing Times), cached server-side by UTC calendar day with stale fallback.",
    endpoints: [
      { method: "GET",  path: "/api/news/nursing",           description: "Returns up to 5 current nursing headlines ({ headlines, date, isStale }); cached by UTC calendar day with stale fallback when feeds fail.", auth: "required" },
      { method: "POST", path: "/api/news/nursing/summarize", description: "Streams a brief MAIA-generated summary (SSE) of one server-validated cached headline (by url); rate-limited daily per user.", auth: "required" },
    ],
  },
  {
    routerKey: "dashboardRouter",
    title: "Daily Dashboard",
    description: "Lightweight endpoints backing the logged-in daily study hub dashboard.",
    endpoints: [
      { method: "GET",  path: "/api/dashboard/mini-quiz",       description: "Returns 5 multiple-choice NCLEX questions for today, stable per user per day (seeded by user + date).", auth: "required" },
      { method: "POST", path: "/api/dashboard/mini-quiz/score",   description: "Upserts the authenticated user's mini-quiz score for a given date (one row per user per day; keeps the best score on conflict).", auth: "required" },
      { method: "GET",  path: "/api/dashboard/mini-quiz/history", description: "Returns the authenticated user's mini-quiz scores for the last 7 days and their 7-day average percentage.", auth: "required" },
      { method: "GET",  path: "/api/dashboard/stats",             description: "Returns dashboard stats for the authenticated user ({ totalReviewed }).", auth: "required" },
    ],
  },
  {
    routerKey: "libraryRouter",
    title: "My Library",
    description: "Per-user saved dashboard items (daily drug, skill of the day, quiz rationales, MAIA responses).",
    endpoints: [
      { method: "GET",    path: "/api/library",      description: "Lists all saved library items for the authenticated user, newest first.", auth: "required" },
      { method: "POST",   path: "/api/library/save", description: "Saves (upserts) a library item by (kind, title) for the authenticated user. Body: { kind: drug|skill|quiz_explanation|maia_response, title, content }.", auth: "required" },
      { method: "DELETE", path: "/api/library/:id",  description: "Deletes one of the authenticated user's saved library items by id.", auth: "required" },
    ],
  },
];

/** Flat list of routerKey strings, used by check-discovery-docs to compare against routes/index.ts. */
export const KNOWN_ROUTER_KEYS = new Set(ROUTE_MANIFEST.map((g) => g.routerKey));
