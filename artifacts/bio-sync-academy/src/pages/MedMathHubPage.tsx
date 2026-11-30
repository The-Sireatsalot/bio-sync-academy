import ClinicalHubPage, { type HubConfig } from "../components/ClinicalHubPage";

const config: HubConfig = {
  // ── Meta ────────────────────────────────────────────────────────────
  metaTitle: "Med Math Knowledge Hub — Bio-Sync Academy",
  metaDescription:
    "Free medication math cheat sheets, video micro-lecture, and NGN-style practice questions covering dosage calculations, IV flow rates, critical care drips, pediatric dosing, Parkland burn formula, and rounding safety rules.",
  metaPath: "/medmath",

  // ── Hero ────────────────────────────────────────────────────────────
  badge: <>🧮 Med Math Knowledge Hub</>,
  headingLine1: "Medication Math:",
  headingAccent: "Clinical Calculations",
  headingLine2: "& Safety",
  subtitle:
    "Your complete self-study module for NCLEX-level medication math — from formulas to clinical practice.",
  featureBullets: [
    "7 downloadable cheat sheets covering the highest-yield med math NCLEX topics",
    "Embedded video micro-lecture for focused review",
    "7 NGN-style practice questions — one per cheat sheet topic",
    "1 token per rationale — each explanation unlocked individually on demand",
  ],

  // ── Theme ────────────────────────────────────────────────────────────
  theme: {
    badgeClasses:
      "inline-flex items-center gap-2 bg-amber-400/10 border border-amber-400/25 rounded-full px-4 py-1.5 text-amber-400 text-xs font-medium mb-6",
    accentText: "text-amber-400",
    cardHoverBorder: "hover:border-amber-400/40",
    downloadBtnClasses:
      "mt-auto inline-flex items-center justify-center gap-2 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 hover:border-amber-400/60 text-amber-400 hover:text-amber-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    questionOptionHover: "hover:border-amber-400/50",
    revealBtnClasses:
      "inline-flex items-center gap-2 bg-amber-400/10 hover:bg-amber-400/20 disabled:opacity-60 disabled:cursor-not-allowed border border-amber-400/30 hover:border-amber-400/60 text-amber-400 hover:text-amber-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    rationaleAccent: "text-amber-400",
    scorePanelClasses:
      "bg-gradient-to-r from-amber-400/10 to-[#0D1422] border border-amber-400/25",
    scoreAccent: "text-amber-400",
  },

  // ── Cheat sheets ─────────────────────────────────────────────────────
  cheatSheets: [
    {
      emoji: "🧮",
      title: "Basic Dosage Calculations",
      description:
        "The D/H×V formula, dimensional analysis, reconstitution of powdered meds, and the critical Do-Not-Crush list.",
      filename: "medmath-basic-dosage.pdf",
    },
    {
      emoji: "💧",
      title: "IV Flow Rates & Drop Factor",
      description:
        "Manual gtt/min calculations, macrodrip vs microdrip tubing, pump mL/hr conversions, and IVPB setup rules.",
      filename: "medmath-iv-flow-rates.pdf",
    },
    {
      emoji: "⚡",
      title: "Critical Care IV Drips",
      description:
        "Weight-based drip formula (mcg/kg/min → mL/hr), vasoactive titration goals, heparin protocols, and insulin drip safety.",
      filename: "medmath-critical-care-drips.pdf",
    },
    {
      emoji: "👶",
      title: "Pediatric Dosing & BSA",
      description:
        "Weight-based daily dosing, Mosteller BSA formula, safe dose range verification, and high-alert pediatric drug rules.",
      filename: "medmath-pediatric-dosing.pdf",
    },
    {
      emoji: "🔥",
      title: "Parkland Burn Formula",
      description:
        "4 mL × kg × %TBSA, fluid distribution (8 hr / 16 hr split), Rule of Nines TBSA assessment, and resuscitation urine output goals.",
      filename: "medmath-parkland-burn.pdf",
    },
    {
      emoji: "⚠️",
      title: "Rounding Rules & Safety",
      description:
        "Volume rounding standards, leading/trailing zero rules, ISMP Do-Not-Use abbreviation list, and PINCH high-alert independent double-check.",
      filename: "medmath-rounding-safety.pdf",
    },
    {
      emoji: "📐",
      title: "Med Math Methodologies",
      description:
        "Multi-step problem approaches, dimensional analysis vs. ratio-proportion vs. formula method selection strategy, unit conversion sequences, and calculator discipline for high-stakes calculations.",
      filename: "medmath-methodologies.pdf",
    },
  ],

  // ── Video ────────────────────────────────────────────────────────────
  video: {
    src: "/videos/medmath-lecture.mp4",
    description: "A focused walkthrough of the highest-yield medication math clinical concepts.",
  },

  // ── Practice questions ───────────────────────────────────────────────
  questions: [
    {
      id: "mm-q1",
      topic: "Basic Dosage Calculations",
      stem: "A provider orders amoxicillin 375 mg PO. The available suspension is labeled 250 mg / 5 mL. Using the D/H × V formula, how many mL should the nurse administer?",
      options: [
        { letter: "A", text: "5 mL" },
        { letter: "B", text: "6 mL" },
        { letter: "C", text: "7.5 mL" },
        { letter: "D", text: "10 mL" },
      ],
      correct: "C",
    },
    {
      id: "mm-q2",
      topic: "IV Flow Rates & Drop Factor",
      stem: "A nurse is to infuse 500 mL of 0.9% NS over 4 hours using macrodrip tubing with a drop factor of 15 gtt/mL. To how many gtt/min should the nurse regulate the flow?",
      options: [
        { letter: "A", text: "21 gtt/min" },
        { letter: "B", text: "28 gtt/min" },
        { letter: "C", text: "31 gtt/min" },
        { letter: "D", text: "35 gtt/min" },
      ],
      correct: "C",
    },
    {
      id: "mm-q3",
      topic: "Critical Care IV Drips",
      stem: "A patient weighing 80 kg is ordered norepinephrine 0.05 mcg/kg/min. The pharmacy supplies norepinephrine 4 mg in 250 mL D5W. What rate (mL/hr) should the nurse program into the infusion pump?",
      options: [
        { letter: "A", text: "12 mL/hr" },
        { letter: "B", text: "15 mL/hr" },
        { letter: "C", text: "18 mL/hr" },
        { letter: "D", text: "21 mL/hr" },
      ],
      correct: "B",
    },
    {
      id: "mm-q4",
      topic: "Pediatric Dosing & BSA Math",
      stem: "A provider orders morphine 2.5 mg IV every 4 hours for a child weighing 15 kg. The safe dose range for pediatric IV morphine is 0.05–0.1 mg/kg/dose. Which action should the nurse take?",
      options: [
        { letter: "A", text: "Administer the dose as ordered — it is within the safe range" },
        { letter: "B", text: "Hold and notify the provider — the dose exceeds the maximum safe range" },
        { letter: "C", text: "Administer half the dose and reassess pain in 30 minutes" },
        { letter: "D", text: "Request a pharmacy consult before any administration" },
      ],
      correct: "B",
    },
    {
      id: "mm-q5",
      topic: "Parkland Burn Formula",
      stem: "A 70 kg adult sustains burns covering 40% TBSA (second and third degree) and arrives 2 hours after the time of injury. Using the Parkland formula, what is the total 24-hour fluid volume, and how many mL should infuse in the first 8 hours as calculated from the time of injury?",
      options: [
        { letter: "A", text: "Total 11,200 mL; first 8 hours: 5,600 mL — but the nurse subtracts 2 hours already elapsed" },
        { letter: "B", text: "Total 11,200 mL; first 8 hours: 5,600 mL — administer all of that volume in the next 2 hours" },
        { letter: "C", text: "Total 4,480 mL; first 8 hours: 2,240 mL" },
        { letter: "D", text: "Total 11,200 mL; first 8 hours: 2,800 mL to infuse over the remaining 6 hours" },
      ],
      correct: "A",
    },
    {
      id: "mm-q6",
      topic: "Rounding Rules & High-Alert Safety",
      stem: "A medication order reads 'insulin regular 5.0 units subcut now.' Which concern should the nurse raise before administering this medication?",
      options: [
        { letter: "A", text: "'Units' should be abbreviated as 'U' to save time and prevent miscommunication" },
        { letter: "B", text: "The trailing zero after the decimal point creates a 10-fold overdose risk if the decimal is misread" },
        { letter: "C", text: "Subcutaneous is not an acceptable route for regular insulin" },
        { letter: "D", text: "Regular insulin cannot be given as a one-time 'now' order without a sliding scale" },
      ],
      correct: "B",
    },
    {
      id: "mm-q7",
      topic: "Med Math Methodologies",
      stem: "A provider orders heparin 1,200 units/hr IV for a patient weighing 80 kg. The pharmacy delivers heparin 25,000 units in 250 mL NS. A student nurse asks which calculation method the RN used to find the infusion rate. The nurse explains she set up the problem as: (1,200 units/hr) ÷ (25,000 units / 250 mL). Which methodology did the nurse use, and why is it preferred for this two-step IV drip scenario?",
      options: [
        { letter: "A", text: "Ratio-proportion method — preferred because it requires fewer conversion steps for weight-based drips" },
        { letter: "B", text: "Dimensional analysis — preferred because it chains units end-to-end so each conversion cancels correctly, reducing setup errors in multi-step calculations" },
        { letter: "C", text: "Formula method (D/H × V) — preferred because it is the fastest approach for any IV calculation" },
        { letter: "D", text: "Desired-over-have — preferred because it eliminates the need to identify a concentration first" },
      ],
      correct: "B",
    },
  ],

  // ── Credits ──────────────────────────────────────────────────────────
  featureKeyPrefix: "medmath-explanation",

  // ── Score ────────────────────────────────────────────────────────────
  scorePerfectText: "Perfect score — master-level med math!",

  // ── CTA ──────────────────────────────────────────────────────────────
  cta: { kind: "medmath-link" },
};

export default function MedMathHubPage() {
  return <ClinicalHubPage config={config} />;
}
