import { Baby } from "lucide-react";
import ClinicalHubPage, { type HubConfig } from "../components/ClinicalHubPage";

const config: HubConfig = {
  // ── Meta ────────────────────────────────────────────────────────────
  metaTitle: "Pediatric Nursing Knowledge Hub — Bio-Sync Academy",
  metaDescription:
    "Free pediatric nursing cheat sheets, video micro-lecture, and NGN-style practice questions covering kidney disorders, vital signs, developmental milestones, respiratory emergencies, congenital heart defects, and medication math.",
  metaPath: "/pediatrics",

  // ── Hero ────────────────────────────────────────────────────────────
  badge: (
    <>
      <Baby className="w-3.5 h-3.5" /> Pediatric Nursing Knowledge Hub
    </>
  ),
  headingLine1: "Pediatric Nursing:",
  headingAccent: "Clinical Pathways",
  headingLine2: "& Renal Essentials",
  subtitle:
    "Your complete self-study module for pediatric nursing — from cheat sheets to clinical practice.",
  featureBullets: [
    "6 downloadable cheat sheets covering the highest-yield pediatric NCLEX topics",
    "Embedded video micro-lecture for focused review",
    "6 NGN-style practice questions — one per cheat sheet topic",
    "1 token per rationale — each explanation unlocked individually on demand",
  ],

  // ── Theme ────────────────────────────────────────────────────────────
  theme: {
    badgeClasses:
      "inline-flex items-center gap-2 bg-pink-500/10 border border-pink-500/25 rounded-full px-4 py-1.5 text-pink-400 text-xs font-medium mb-6",
    accentText: "text-pink-400",
    cardHoverBorder: "hover:border-pink-500/40",
    downloadBtnClasses:
      "mt-auto inline-flex items-center justify-center gap-2 bg-pink-500/10 hover:bg-pink-500/20 border border-pink-500/30 hover:border-pink-500/60 text-pink-400 hover:text-pink-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    questionOptionHover: "hover:border-pink-500/50",
    revealBtnClasses:
      "inline-flex items-center gap-2 bg-pink-500/10 hover:bg-pink-500/20 disabled:opacity-60 disabled:cursor-not-allowed border border-pink-500/30 hover:border-pink-500/60 text-pink-400 hover:text-pink-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    rationaleAccent: "text-pink-400",
    scorePanelClasses:
      "bg-gradient-to-r from-pink-500/10 to-[#0D1422] border border-pink-500/25",
    scoreAccent: "text-pink-400",
  },

  // ── Cheat sheets ─────────────────────────────────────────────────────
  cheatSheets: [
    {
      emoji: "🫘",
      title: "Kidney Disorders",
      description:
        "Nephrotic vs. nephritic syndrome — key differences, labs, edema management, and nursing priorities.",
      filename: "kidney-disorders.pdf",
    },
    {
      emoji: "📊",
      title: "Vital Signs & Labs",
      description:
        "Age-specific normal ranges for HR, RR, BP, and SpO₂ — with red-flag thresholds and immediate nursing actions.",
      filename: "vital-signs-labs.pdf",
    },
    {
      emoji: "🧠",
      title: "Developmental Milestones",
      description:
        "Erikson and Piaget stages from infancy through adolescence with hospitalization-specific nursing implications.",
      filename: "developmental-milestones.pdf",
    },
    {
      emoji: "🫁",
      title: "Respiratory Emergencies",
      description:
        "Croup vs. epiglottitis differential, RSV, asthma, and the interventions that are absolutely contraindicated.",
      filename: "respiratory-emergencies.pdf",
    },
    {
      emoji: "❤️",
      title: "Congenital Heart Defects",
      description:
        "Acyanotic vs. cyanotic defects, Tet spell response, post-op nursing care, and hemodynamic priorities.",
      filename: "congenital-heart-defects.pdf",
    },
    {
      emoji: "💊",
      title: "Medication Math",
      description:
        "Weight-based dosing calculations, safe dose range verification, and common pediatric medication gotchas.",
      filename: "medication-math.pdf",
    },
  ],

  // ── Video ────────────────────────────────────────────────────────────
  video: {
    src: "/videos/pediatric-lecture.mp4",
    description: "A focused walkthrough of the highest-yield pediatric clinical concepts.",
  },

  // ── Practice questions ───────────────────────────────────────────────
  questions: [
    {
      id: "ped-q1",
      topic: "Kidney Disorders",
      stem: "A nurse is caring for a 5-year-old with nephrotic syndrome. Which assessment finding is the priority nursing concern?",
      options: [
        { letter: "A", text: "Gross hematuria and tea-colored urine" },
        { letter: "B", text: "Severe periorbital edema and decreased urine output" },
        { letter: "C", text: "Blood pressure of 145/92 mmHg" },
        { letter: "D", text: "Mild abdominal pain rated 3/10" },
      ],
      correct: "B",
    },
    {
      id: "ped-q2",
      topic: "Vital Signs & Labs",
      stem: "A nurse auscultates an apical heart rate of 86 bpm in a healthy 3-month-old infant at a well-child visit. What is the nurse's priority action?",
      options: [
        { letter: "A", text: "Document the finding as normal and continue the assessment" },
        { letter: "B", text: "Apply a pulse oximeter and recheck in 5 minutes" },
        { letter: "C", text: "Notify the provider immediately" },
        { letter: "D", text: "Position the infant supine and administer supplemental oxygen" },
      ],
      correct: "C",
    },
    {
      id: "ped-q3",
      topic: "Developmental Milestones",
      stem: "A 2-year-old hospitalized for a UTI clings to her mother and screams whenever the nurse approaches. According to Erikson's theory, which nursing intervention is most appropriate?",
      options: [
        { letter: "A", text: "Allow the mother to leave for rest periods to reduce reinforcement of clinging behavior" },
        { letter: "B", text: "Encourage the mother to stay at the bedside and maintain the child's usual home routines" },
        { letter: "C", text: "Distract the child with toys to build trust and independence" },
        { letter: "D", text: "Explain all procedures in simple terms to develop the child's initiative" },
      ],
      correct: "B",
    },
    {
      id: "ped-q4",
      topic: "Respiratory Emergencies",
      stem: "A 4-year-old presents with sudden-onset high fever (40.1°C), drooling, muffled voice, and is sitting leaning forward with the chin thrust out. What is the nurse's immediate priority action?",
      options: [
        { letter: "A", text: "Inspect the child's oropharynx using a tongue depressor to assess the airway" },
        { letter: "B", text: "Administer nebulized racemic epinephrine and reassess in 20 minutes" },
        { letter: "C", text: "Keep the child in a position of comfort and immediately notify the provider" },
        { letter: "D", text: "Place the child in a cool-mist tent and apply a nasal cannula at 2 L/min" },
      ],
      correct: "C",
    },
    {
      id: "ped-q5",
      topic: "Congenital Heart Defects",
      stem: "An infant with Tetralogy of Fallot suddenly becomes deeply cyanotic, hyperpneic, and inconsolably agitated after a diaper change. What is the nurse's priority intervention?",
      options: [
        { letter: "A", text: "Apply supplemental oxygen at 6 L/min via non-rebreather mask" },
        { letter: "B", text: "Place the infant in the knee-to-chest position" },
        { letter: "C", text: "Obtain a STAT 12-lead ECG" },
        { letter: "D", text: "Administer a rapid IV fluid bolus of normal saline" },
      ],
      correct: "B",
    },
    {
      id: "ped-q6",
      topic: "Medication Math",
      stem: "A provider orders amoxicillin 300 mg PO every 8 hours for a child weighing 20 kg. The safe pediatric dosage range for amoxicillin is 25–50 mg/kg/day. What action should the nurse take?",
      options: [
        { letter: "A", text: "Administer the dose as ordered — it falls within the safe daily range" },
        { letter: "B", text: "Hold the dose and notify the provider — the daily dose exceeds the maximum safe range" },
        { letter: "C", text: "Administer half the dose and reassess the child's response after 4 hours" },
        { letter: "D", text: "Contact pharmacy for dose verification before any administration" },
      ],
      correct: "A",
    },
  ],

  // ── Credits ──────────────────────────────────────────────────────────
  featureKeyPrefix: "pediatrics-explanation",

  // ── Score ────────────────────────────────────────────────────────────
  scorePerfectText: "Perfect score — excellent pediatric nursing knowledge!",

  // ── CTA ──────────────────────────────────────────────────────────────
  cta: {
    kind: "standard",
    heading: "Ready to go deeper on pediatrics?",
    subtext:
      "Generate personalized NGN questions, get MAIA to explain any concept, or start a full pathway.",
  },
};

export default function PediatricsPage() {
  return <ClinicalHubPage config={config} />;
}
