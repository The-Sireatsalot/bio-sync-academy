import { FlaskConical, ArrowRight, BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import ClinicalHubPage, { type HubConfig } from "../components/ClinicalHubPage";
import { cardiovascularCheatSheets, cardiovascularQuestions } from "../data/pharmacologyCardiovascular";

// Keep the former cards and questions available as legacy data; none are linked
// or displayed by the current Pharmacology hub.
export const legacyPharmacologyConfig: HubConfig = {
  // ── Meta ────────────────────────────────────────────────────────────
  metaTitle: "🧪 Pharmacology Essentials — Bio-Sync Academy",
  metaDescription:
    "Free pharmacology cheat sheets and NGN-style practice questions covering cardiac and antihypertensive drugs, high-alert meds and antidotes, autonomic and psychotropic pharmacology, antibiotics and antimicrobials, and respiratory and GI pharmacology.",
  metaPath: "/pharmacology",

  // ── Hero ────────────────────────────────────────────────────────────
  badge: (
    <>
      <FlaskConical className="w-3.5 h-3.5" /> 🧪 Pharmacology Essentials
    </>
  ),
  headingLine1: "Pharmacology Essentials:",
  headingAccent: "High-Yield Drug Classes",
  headingLine2: "& Safety Priorities",
  subtitle:
    "Your complete self-study module for nursing pharmacology — from cheat sheets to clinical practice.",
  featureBullets: [
    "5 downloadable cheat sheets covering the highest-yield pharmacology NCLEX topics",
    "5 NGN-style practice questions — one per cheat sheet topic",
    "1 token per rationale — each explanation unlocked individually on demand",
  ],

  // ── Theme ────────────────────────────────────────────────────────────
  theme: {
    badgeClasses:
      "inline-flex items-center gap-2 bg-purple-500/10 border border-purple-500/25 rounded-full px-4 py-1.5 text-purple-400 text-xs font-medium mb-6",
    accentText: "text-purple-400",
    cardHoverBorder: "hover:border-purple-500/40",
    downloadBtnClasses:
      "mt-auto inline-flex items-center justify-center gap-2 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 hover:border-purple-500/60 text-purple-400 hover:text-purple-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    questionOptionHover: "hover:border-purple-500/50",
    revealBtnClasses:
      "inline-flex items-center gap-2 bg-purple-500/10 hover:bg-purple-500/20 disabled:opacity-60 disabled:cursor-not-allowed border border-purple-500/30 hover:border-purple-500/60 text-purple-400 hover:text-purple-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    rationaleAccent: "text-purple-400",
    scorePanelClasses:
      "bg-gradient-to-r from-purple-500/10 to-[#0D1422] border border-purple-500/25",
    scoreAccent: "text-purple-400",
  },

  // ── Cheat sheets ─────────────────────────────────────────────────────
  cheatSheets: [
    {
      emoji: "❤️‍🔥",
      title: "Cardiac & Antihypertensive",
      description:
        "ACE inhibitors, ARBs, beta blockers, CCBs, loop/K-sparing diuretics — hold parameters, grapefruit interaction, and potassium monitoring.",
      filename: "cardiac-antihypertensive-pharmacology.pdf",
    },
    {
      emoji: "⚠️",
      title: "High-Alert Meds & Antidotes",
      description:
        "Anticoagulant reversal agents, insulin safety (double-check rule), digoxin toxicity, opioid/benzo reversal, and acetaminophen antidote.",
      filename: "high-alert-meds-antidotes.pdf",
    },
    {
      emoji: "🧠",
      title: "Autonomic & Psychotropic",
      description:
        "SLUDGE vs. anticholinergic effects, SSRIs/MAOIs/serotonin syndrome, clozapine agranulocytosis, EPS and tardive dyskinesia.",
      filename: "autonomic-psychotropic-pharmacology.pdf",
    },
    {
      emoji: "🦠",
      title: "Antibiotics & Antimicrobials",
      description:
        "Penicillin allergy cross-reactivity, aminoglycoside nephrotoxicity monitoring, fluoroquinolone contraindications, and antiviral nursing priorities.",
      filename: "antibiotics-antimicrobials-pharmacology.pdf",
    },
    {
      emoji: "🫁",
      title: "Respiratory & GI Pharmacology",
      description:
        "SABA vs. ICS inhalers, leukotriene modifiers, thrush prevention, PPI long-term risks, antiemetic QT prolongation, and laxative contraindications.",
      filename: "respiratory-gi-pharmacology.pdf",
    },
  ],

  // ── Video ────────────────────────────────────────────────────────────
  // Pharmacology hub does not have a video section
  video: null,

  // ── Practice questions ───────────────────────────────────────────────
  questions: [
    {
      id: "pharm-q1",
      topic: "Cardiac & Antihypertensive",
      stem: "A patient on lisinopril develops sudden severe swelling of the lips, tongue, and throat 2 hours after the first dose. What is the nurse's priority action?",
      options: [
        { letter: "A", text: "Administer diphenhydramine IV and continue the medication at half dose" },
        { letter: "B", text: "Discontinue lisinopril immediately and administer IM epinephrine" },
        { letter: "C", text: "Hold the next dose and notify the provider to switch to an ARB" },
        { letter: "D", text: "Apply ice packs to the swelling and monitor the airway every 15 minutes" },
      ],
      correct: "B",
    },
    {
      id: "pharm-q2",
      topic: "High-Alert Meds & Antidotes",
      stem: "A nurse is about to administer 8 units of insulin lispro to a patient before breakfast. Before giving the injection, what is the most important independent nursing action?",
      options: [
        { letter: "A", text: "Check the patient's most recent HbA1c value" },
        { letter: "B", text: "Have a second registered nurse independently verify the insulin type, vial concentration, and syringe units" },
        { letter: "C", text: "Confirm the patient's sliding-scale order from the previous shift" },
        { letter: "D", text: "Document the dose in the MAR after administration" },
      ],
      correct: "B",
    },
    {
      id: "pharm-q3",
      topic: "Autonomic & Psychotropic",
      stem: "A patient taking phenelzine (an MAOI) for depression reports eating a large serving of aged cheddar cheese at dinner. One hour later, the patient presents with a severe pounding headache, flushing, and a blood pressure of 198/114 mmHg. What is the priority nursing action?",
      options: [
        { letter: "A", text: "Administer acetaminophen and reassess in 30 minutes" },
        { letter: "B", text: "Recognize a hypertensive crisis from tyramine interaction and notify the provider immediately" },
        { letter: "C", text: "Hold the next MAOI dose and document the finding" },
        { letter: "D", text: "Provide the patient with education about dietary restrictions for future meals" },
      ],
      correct: "B",
    },
    {
      id: "pharm-q4",
      topic: "Antibiotics & Antimicrobials",
      stem: "A patient is receiving IV gentamicin (an aminoglycoside) for a serious gram-negative infection. Which assessment finding requires the nurse to hold the dose and contact the provider?",
      options: [
        { letter: "A", text: "Serum creatinine has risen from 0.9 mg/dL to 1.8 mg/dL since therapy started" },
        { letter: "B", text: "The patient reports mild nausea 30 minutes after the infusion" },
        { letter: "C", text: "The patient's WBC count decreased from 14,000 to 11,000 cells/µL" },
        { letter: "D", text: "Gentamicin trough level is 0.8 mcg/mL (therapeutic range 0.5–2 mcg/mL)" },
      ],
      correct: "A",
    },
    {
      id: "pharm-q5",
      topic: "Respiratory & GI Pharmacology",
      stem: "A patient is prescribed fluticasone (an inhaled corticosteroid) twice daily for asthma. Two weeks later, the patient reports developing a white coating on the tongue and throat soreness. What instruction should the nurse reinforce?",
      options: [
        { letter: "A", text: "Switch to using the inhaler at bedtime only to reduce side effects" },
        { letter: "B", text: "Rinse the mouth with water and spit it out immediately after each inhaler use" },
        { letter: "C", text: "Gargle with an antifungal mouthwash before each inhaler dose" },
        { letter: "D", text: "Reduce the inhaler dose to once daily until the symptoms resolve" },
      ],
      correct: "B",
    },
  ],

  // ── Credits ──────────────────────────────────────────────────────────
  featureKeyPrefix: "pharmacology-explanation",

  // ── Score ────────────────────────────────────────────────────────────
  scorePerfectText: "Perfect score — excellent pharmacology knowledge!",

  // ── CTA ──────────────────────────────────────────────────────────────
  cta: {
    kind: "standard",
    heading: "Ready to go deeper on pharmacology?",
    subtext:
      "Generate personalized NGN questions, get MAIA to explain any concept, or start a full pathway.",
  },
};

export const pharmacologyConfig: HubConfig = {
  ...legacyPharmacologyConfig,
  metaDescription: "5 downloadable cardiovascular pharmacology cheat sheets and 5 NCLEX-style practice questions, one per cheat sheet, with free rationales after answering.",
  featureBullets: [
    "5 downloadable cardiovascular pharmacology cheat sheets",
    "5 NCLEX-style practice questions, one per cheat sheet.",
    "Free rationales after answering — no credits required.",
  ],
  cheatSheets: cardiovascularCheatSheets,
  questions: cardiovascularQuestions,
  rationaleMode: "free",
  questionStyle: "NCLEX",
  onCheatSheetDownload: (sheet) => {
    if (typeof window === "undefined") return;
    try {
      const analytics = window as Window & {
        gtag?: (command: "event", name: string, data: { sheet: string }) => void;
      };
      if (sheet.slug) analytics.gtag?.("event", "cheat_sheet_download", { sheet: sheet.slug });
    } catch {
      // A missing or failed analytics tag must never prevent the PDF download.
    }
  },
  cta: {
    kind: "standard",
    heading: "Ready to go deeper on pharmacology?",
    subtext: "Generate personalized NCLEX-style questions, get MAIA to explain any concept, or start a full pathway.",
  },
};

export default function PharmacologyPage() {
  return (
    <>
      {/* NCLEX Pharmacology Study Guide banner — above the hub hero */}
      <div className="bg-gradient-to-r from-purple-500/10 to-[#0D1422] border-b border-purple-500/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <Link
            to="/nclex-pharmacology-study"
            className="flex items-center justify-between gap-4 group"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                <FlaskConical className="w-4 h-4 text-purple-400" />
              </div>
              <p className="text-sm text-[#C8D6E8]">
                <span className="font-semibold text-purple-300">NCLEX Pharmacology Study Guide</span>
                <span className="hidden sm:inline text-[#8A9BB0]"> — drug suffixes, high-yield classes, top meds &amp; mnemonics</span>
              </p>
            </div>
            <span className="flex items-center gap-1 text-xs font-semibold text-purple-400 group-hover:text-purple-300 transition-colors shrink-0">
              Study now <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      </div>

      {/* Practice Questions CTA — links to the full pharmacology question bank */}
      <div className="bg-[#0D1422] border-b border-purple-500/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <Link
            to="/pharmacology-questions"
            className="flex items-center justify-between gap-4 group"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4 text-purple-400" />
              </div>
              <p className="text-sm text-[#C8D6E8]">
                <span className="font-semibold text-purple-300">Pharmacology Question Bank</span>
                <span className="hidden sm:inline text-[#8A9BB0]"> — full adaptive question bank, locked to pharmacology</span>
              </p>
            </div>
            <span className="flex items-center gap-1 text-xs font-semibold text-purple-400 group-hover:text-purple-300 transition-colors shrink-0">
              Practice Questions <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      </div>

      <ClinicalHubPage config={pharmacologyConfig} />
    </>
  );
}
