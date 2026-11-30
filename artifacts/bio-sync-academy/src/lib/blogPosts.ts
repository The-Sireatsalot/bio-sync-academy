/**
 * Canonical blog post manifest — single source of truth for post metadata.
 *
 * Used by:
 *   - BlogPage.tsx  (listing page)
 *   - BlogPostPage.tsx  (detail page — imports metadata, keeps content inline)
 *   - entry-server.tsx  (re-exported so prerender.mjs can drive route generation)
 */

export interface BlogPostMeta {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  readTime: string;
  date: string;
  dateISO: string;
  featured?: boolean;
}

export const BLOG_POSTS: BlogPostMeta[] = [
  {
    id: "nclex-delegation-guide",
    title: "NCLEX Delegation Questions — How to Answer Every Time",
    excerpt:
      "Delegation questions are a guaranteed part of every NCLEX exam. Master the five rights of delegation, RN vs LPN vs UAP scope, and the exact framework that makes these questions predictable.",
    category: "NCLEX Prep",
    readTime: "8 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "fluid-electrolytes-nursing",
    title: "Fluid and Electrolytes Nursing Guide — NCLEX Mastery",
    excerpt:
      "Fluid and electrolyte imbalances touch every body system and appear on nearly every NCLEX. This guide covers all six major electrolytes, IV fluid types, and the nursing priorities that get questions right.",
    category: "NCLEX Prep",
    readTime: "13 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "cardiac-medications-nursing",
    title: "Cardiac Medications Every Nurse Must Know",
    excerpt:
      "Antihypertensives, antiarrhythmics, heart failure drugs, and anticoagulants — this guide breaks down the cardiac pharmacology that fills med-surg floors and NCLEX exams alike.",
    category: "Clinical",
    readTime: "12 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "nclex-priority-questions",
    title: "How to Answer NCLEX Priority Questions — The Complete Framework",
    excerpt:
      "Priority questions are the most common source of failure on the NCLEX-RN. This guide gives you the exact decision-making framework — ABCs, Maslow, and clinical judgment — to answer them correctly every time.",
    category: "NCLEX Prep",
    readTime: "9 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "ace-inhibitor-nursing",
    title: "ACE Inhibitor Nursing Considerations — Complete Guide",
    excerpt:
      "ACE inhibitors are first-line for hypertension, heart failure, and diabetic nephropathy. This guide covers mechanism, the dry cough and angioedema warnings, hyperkalemia risk, and every NCLEX-tested nursing consideration.",
    category: "Clinical",
    readTime: "9 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "nclex-mental-health-nursing",
    title: "NCLEX Mental Health Nursing — Key Concepts and Practice Questions",
    excerpt:
      "Mental health questions make up 6–12% of the NCLEX. This guide covers therapeutic communication, priority safety assessments, psychiatric medications, and the therapeutic milieu concepts you need to pass.",
    category: "NCLEX Prep",
    readTime: "11 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "beta-blocker-nursing-guide",
    title: "Beta Blocker Nursing Considerations — Complete Guide",
    excerpt:
      "Beta blockers are among the most prescribed cardiac drugs in the world — and one of the most tested on the NCLEX. This complete guide covers mechanism, assessment, side effects, patient teaching, and every nursing consideration nurses need to know.",
    category: "Clinical",
    readTime: "11 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: false,
  },
  {
    id: "nclex-pharmacology-tips",
    title: "Top 20 NCLEX Pharmacology Tips Every Nursing Student Needs",
    excerpt:
      "Pharmacology is the #1 source of missed NCLEX questions. These 20 targeted tips cover drug classes, nursing priorities, and test-taking strategies to help you pass the first time.",
    category: "NCLEX Prep",
    readTime: "12 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    featured: true,
  },
  {
    id: "nclex-high-yield-2026",
    title: "10 High-Yield NCLEX Topics Every Nursing Student Must Know in 2026",
    excerpt:
      "From priority delegation to pharmacology, these ten topics appear on nearly every NCLEX exam and are responsible for the majority of student failures. Here's what you need to know.",
    category: "NCLEX Prep",
    readTime: "6 min read",
    date: "Jun 18, 2026",
    dateISO: "2026-06-18",
    featured: true,
  },
  {
    id: "maia-pharmacology-faster",
    title: "How MAIA Helps You Learn Pharmacology 3x Faster",
    excerpt:
      "We analyzed 50,000 MAIA conversations to identify the most effective study strategies. The results might surprise you.",
    category: "Platform",
    readTime: "4 min read",
    date: "Jun 14, 2026",
    dateISO: "2026-06-14",
  },
];

/** Map keyed by id for O(1) lookup. */
export const BLOG_POSTS_BY_ID: Record<string, BlogPostMeta> = Object.fromEntries(
  BLOG_POSTS.map((p) => [p.id, p]),
);
