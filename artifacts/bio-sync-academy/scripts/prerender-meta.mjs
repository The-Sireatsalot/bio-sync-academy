/**
 * prerender-meta.mjs
 *
 * Post-build step: for every known public route, write a static index.html that
 * has the route-specific <title>, <meta name="description">, <link rel="canonical">,
 * og:url, og:title, og:description, og:image, and twitter equivalents baked in.
 *
 * Social bots and AI crawlers receive these tags immediately without executing JS.
 * Google's own crawler also gets the right <title> for faster indexing.
 *
 * The script runs AFTER `vite build`. It reads the shell HTML that Vite emitted
 * and writes a copy into each route's directory in dist/public/.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "dist", "public");
const shellPath = path.join(distDir, "index.html");

if (!fs.existsSync(shellPath)) {
  console.error("[prerender-meta] dist/public/index.html not found — run vite build first.");
  process.exit(1);
}

const SITE_URL = "https://biosyncacademy.com";
const OG_IMAGE = `${SITE_URL}/opengraph.jpg`;
const SITE_NAME = "Bio-Sync Academy";

const ROUTES = [
  {
    path: "/",
    title: "Bio-Sync Academy — NCLEX Practice & Nursing Education",
    description:
      "Pass the NCLEX and build clinical competence with AI-powered study pathways, an adaptive question bank, drug cards, and MAIA — your personal AI nursing tutor.",
  },
  {
    path: "/pricing",
    title: "Pricing — Bio-Sync Academy",
    description:
      "Choose the plan that fits your study needs. Free, Pro, Pro Plus, and Max tiers with unlimited NCLEX practice, MAIA AI tutoring, clinical tools, and more.",
  },
  {
    path: "/nclex",
    title: "NCLEX Practice Bank — Bio-Sync Academy",
    description:
      "Adaptive NCLEX question bank with 270+ questions, difficulty filters, detailed rationale, and AI-powered coaching from MAIA to accelerate exam readiness.",
  },
  {
    path: "/maia",
    title: "MAIA AI Tutor — Bio-Sync Academy",
    description:
      "Chat with MAIA, your 24/7 AI nursing tutor. Get instant explanations, test prep coaching, and clinical guidance in General Mode or Study Mode.",
  },
  {
    path: "/clinical",
    title: "Clinical Tools — Bio-Sync Academy",
    description:
      "Drug-drug interaction checker, dosing calculator, and clinical scenario generator — essential tools for nursing students and new grad nurses.",
  },
  {
    path: "/drugs",
    title: "Drug Cards — Bio-Sync Academy",
    description:
      "Browse nursing drug cards with mechanism of action, dosing, contraindications, and nursing implications — organized for NCLEX and clinical practice.",
  },
  {
    path: "/pathways",
    title: "Study Pathways — Bio-Sync Academy",
    description:
      "Duolingo-style nursing courses covering cardiovascular pharmacology, therapeutic communication, and more. Learn through lessons, quizzes, and spaced repetition.",
  },
  {
    path: "/discovery",
    title: "Discovery Hub — Bio-Sync Academy",
    description:
      "Browse community-generated nursing study pathways. Filter by topic, difficulty, and rating to find the best resources for your NCLEX prep.",
  },
  {
    path: "/community",
    title: "Community — Bio-Sync Academy",
    description:
      "Connect with nursing students and new grads. Join forums, read the blog, collaborate in study teams, and share resources with your cohort.",
  },
  {
    path: "/learn",
    title: "Learn — Bio-Sync Academy",
    description:
      "Structured nursing education resources for NCLEX prep, pharmacology, clinical skills, and more — learn at your own pace with Bio-Sync Academy.",
  },
  {
    path: "/marketplace",
    title: "Marketplace — Bio-Sync Academy",
    description:
      "Discover and share premium nursing study resources, question decks, and pathways created by top nursing educators and students.",
  },
  {
    path: "/blog",
    title: "Nursing Education Blog — Bio-Sync Academy",
    description:
      "Expert articles on NCLEX prep strategies, pharmacology, clinical skills, and nursing student life — written for nursing students by nursing educators.",
  },
  {
    path: "/knowledge-web",
    title: "Knowledge Web — Bio-Sync Academy",
    description:
      "Visualize connections between nursing concepts, pharmacology, and clinical principles in an interactive knowledge graph built for NCLEX mastery.",
  },
  {
    path: "/affiliate",
    title: "Affiliate Program — Bio-Sync Academy",
    description:
      "Earn commissions by referring nursing students to Bio-Sync Academy. Join our affiliate program and help more students pass the NCLEX.",
  },
  {
    path: "/privacy",
    title: "Privacy Policy — Bio-Sync Academy",
    description:
      "Read the Bio-Sync Academy privacy policy to understand how we collect, use, and protect your personal information.",
  },
  {
    path: "/terms",
    title: "Terms of Service — Bio-Sync Academy",
    description:
      "Review the Bio-Sync Academy terms of service that govern your use of our nursing education platform.",
  },
  {
    path: "/refund",
    title: "Refund Policy — Bio-Sync Academy",
    description:
      "Bio-Sync Academy refund policy — learn about our satisfaction guarantee and how to request a refund.",
  },
];

/** Build the meta block for a given route. */
function buildMetaBlock(route) {
  const canonical = `${SITE_URL}${route.path}`;
  const title = route.title.replace(/&/g, "&amp;");
  const desc = route.description.replace(/"/g, "&quot;");

  return `    <title>${title}</title>
    <meta name="description" content="${desc}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />`;
}

/** Replace the existing meta block in shell HTML with route-specific tags. */
function injectMeta(shellHtml, route) {
  const metaBlock = buildMetaBlock(route);

  // Replace everything between <head> start markers and the favicon link
  return shellHtml.replace(
    /(<head[^>]*>[\s\S]*?<meta name="viewport"[^>]*\/>)[\s\S]*?(<link rel="icon")/,
    `$1\n${metaBlock}\n    $2`,
  );
}

const shellHtml = fs.readFileSync(shellPath, "utf-8");

let count = 0;

for (const route of ROUTES) {
  const routeDir =
    route.path === "/"
      ? distDir
      : path.join(distDir, ...route.path.replace(/^\//, "").split("/"));

  fs.mkdirSync(routeDir, { recursive: true });

  const outPath = path.join(routeDir, "index.html");

  // For root, update in-place; for sub-routes write a new file
  const injected = injectMeta(shellHtml, route);
  fs.writeFileSync(outPath, injected, "utf-8");
  count++;

  console.log(`[prerender-meta] ${route.path} → ${path.relative(distDir, outPath)}`);
}

console.log(`[prerender-meta] Done. ${count} routes stamped.`);
