export interface RouteMeta {
  title: string;
  description: string;
  path: string;
}

export const SITE_URL = "https://biosyncacademy.com";
export const SITE_NAME = "Bio-Sync Academy";
export const DEFAULT_OG_IMAGE = "/opengraph.jpg";

const ALL_ROUTE_META: Record<string, RouteMeta> = {
  "/": {
    path: "/",
    title: "Daily NCLEX Training — Bio-Sync Academy",
    description:
      "Build a smarter daily NCLEX routine with guided study plans, cheat sheets, mini quizzes, case studies, and MAIA, your clinical AI tutor.",
  },
  "/pricing": {
    path: "/pricing",
    title: "Pricing — Bio-Sync Academy",
    description:
      "Choose the plan that fits your study needs. Free, Pro, Pro Plus, and Max tiers with unlimited NCLEX practice, MAIA AI tutoring, clinical tools, and more.",
  },
  "/models": {
    path: "/models",
    title: "Turner Syndrome Heart Model — Bio-Sync Academy",
    description:
      "Explore the educational Turner Syndrome Heart Model, visit its Etsy listing, request a school quote, or suggest a different anatomical model.",
  },
  "/nclex": {
    path: "/nclex",
    title: "NCLEX Practice Bank — Bio-Sync Academy",
    description:
      "Adaptive NCLEX question bank with 270+ questions, difficulty filters, detailed rationale, and AI-powered coaching from MAIA to accelerate exam readiness.",
  },
  "/maia": {
    path: "/maia",
    title: "MAIA AI Tutor — Bio-Sync Academy",
    description:
      "Chat with MAIA, your 24/7 AI nursing tutor. Get instant explanations, test prep coaching, and clinical guidance in General Mode or Study Mode.",
  },
  "/clinical": {
    path: "/clinical",
    title: "Clinical Tools — Bio-Sync Academy",
    description:
      "Drug-drug interaction checker, dosing calculator, and clinical scenario generator — essential tools for nursing students and new grad nurses.",
  },
  "/drugs": {
    path: "/drugs",
    title: "Drug Cards — Bio-Sync Academy",
    description:
      "Browse nursing drug cards with mechanism of action, dosing, contraindications, and nursing implications — organized for NCLEX and clinical practice.",
  },
  "/pathways": {
    path: "/pathways",
    title: "Study Pathways — Bio-Sync Academy",
    description:
      "Duolingo-style nursing courses covering cardiovascular pharmacology, therapeutic communication, and more. Learn through lessons, quizzes, and spaced repetition.",
  },
  "/discovery": {
    path: "/discovery",
    title: "Discovery Hub — Bio-Sync Academy",
    description:
      "Browse community-generated nursing study pathways. Filter by topic, difficulty, and rating to find the best resources for your NCLEX prep.",
  },
  "/community": {
    path: "/community",
    title: "Community — Bio-Sync Academy",
    description:
      "Connect with nursing students and new grads. Join forums, read the blog, collaborate in study teams, and share resources with your cohort.",
  },
  "/learn": {
    path: "/learn",
    title: "Learn — Bio-Sync Academy",
    description:
      "Structured nursing education resources for NCLEX prep, pharmacology, clinical skills, and more — learn at your own pace with Bio-Sync Academy.",
  },
  "/marketplace": {
    path: "/marketplace",
    title: "Marketplace — Bio-Sync Academy",
    description:
      "Discover and share premium nursing study resources, question decks, and pathways created by top nursing educators and students.",
  },
  "/nclex-pharmacology-study": {
    path: "/nclex-pharmacology-study",
    title: "NCLEX Pharmacology Study Guide — Bio-Sync Academy",
    description:
      "Master NCLEX pharmacology with drug class frameworks, high-yield tips, AI-powered practice questions, and MAIA tutoring. Free question bank and drug cards for nursing students.",
  },
  "/blog": {
    path: "/blog",
    title: "Nursing Education Blog — Bio-Sync Academy",
    description:
      "Expert articles on NCLEX prep strategies, pharmacology, clinical skills, and nursing student life — written for nursing students by nursing educators.",
  },
  "/knowledge-web": {
    path: "/knowledge-web",
    title: "Knowledge Web — Bio-Sync Academy",
    description:
      "Visualize connections between nursing concepts, pharmacology, and clinical principles in an interactive knowledge graph built for NCLEX mastery.",
  },
  "/affiliate": {
    path: "/affiliate",
    title: "Affiliate Program — Bio-Sync Academy",
    description:
      "Earn commissions by referring nursing students to Bio-Sync Academy. Join our affiliate program and help more students pass the NCLEX.",
  },
  "/privacy": {
    path: "/privacy",
    title: "Privacy Policy — Bio-Sync Academy",
    description: "Read the Bio-Sync Academy privacy policy to understand how we collect, use, and protect your personal information.",
  },
  "/terms": {
    path: "/terms",
    title: "Terms of Service — Bio-Sync Academy",
    description: "Review the Bio-Sync Academy terms of service that govern your use of our nursing education platform.",
  },
  "/refund": {
    path: "/refund",
    title: "Refund Policy — Bio-Sync Academy",
    description: "Bio-Sync Academy refund policy — learn about our satisfaction guarantee and how to request a refund.",
  },
};

import { PATHWAYS_PUBLIC_AT_BUILD, PATHWAYS_RELATED_ROUTES } from "./pathwayFeatureConfig";

export const ROUTE_META: Record<string, RouteMeta> = Object.fromEntries(
  Object.entries(ALL_ROUTE_META).filter(([routePath]) =>
    PATHWAYS_PUBLIC_AT_BUILD ||
    !PATHWAYS_RELATED_ROUTES.some(
      (hiddenPath) => routePath === hiddenPath || routePath.startsWith(`${hiddenPath}/`),
    ),
  ),
);

export function getRouteMeta(path: string): RouteMeta {
  return (
    ROUTE_META[path] ?? {
      path,
      title: SITE_NAME,
      description:
        "Pass the NCLEX and build clinical competence with AI-powered study pathways, an adaptive question bank, drug cards, and MAIA — your personal AI nursing tutor.",
    }
  );
}
