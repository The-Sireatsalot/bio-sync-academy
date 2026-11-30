import { Stethoscope } from "lucide-react";
import ClinicalHubPage, { type HubConfig } from "../components/ClinicalHubPage";

const config: HubConfig = {
  // ── Meta ────────────────────────────────────────────────────────────
  metaTitle: "Med-Surg Nursing Knowledge Hub — Bio-Sync Academy",
  metaDescription:
    "Free med-surg nursing cheat sheets, video micro-lecture, and NGN-style practice questions covering acid-base imbalances, electrolyte imbalances, critical care cardiac rhythms, endocrine emergencies, acute neuro emergencies, and shock states & hemodynamics.",
  metaPath: "/medsurg",

  // ── Hero ────────────────────────────────────────────────────────────
  badge: (
    <>
      <Stethoscope className="w-3.5 h-3.5" /> Med-Surg Nursing Knowledge Hub
    </>
  ),
  headingLine1: "Med-Surg Nursing:",
  headingAccent: "Clinical Essentials",
  headingLine2: "& Critical Care",
  subtitle:
    "Your complete self-study module for adult med-surg nursing — from cheat sheets to clinical practice.",
  featureBullets: [
    "10 downloadable cheat sheets covering the highest-yield med-surg NCLEX topics",
    "Embedded video micro-lecture for focused review",
    "10 NGN-style practice questions — one per cheat sheet topic",
    "1 token per rationale — each explanation unlocked individually on demand",
  ],

  // ── Theme ────────────────────────────────────────────────────────────
  theme: {
    badgeClasses:
      "inline-flex items-center gap-2 bg-teal-500/10 border border-teal-500/25 rounded-full px-4 py-1.5 text-teal-400 text-xs font-medium mb-6",
    accentText: "text-teal-400",
    cardHoverBorder: "hover:border-teal-500/40",
    downloadBtnClasses:
      "mt-auto inline-flex items-center justify-center gap-2 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 hover:border-teal-500/60 text-teal-400 hover:text-teal-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    questionOptionHover: "hover:border-teal-500/50",
    revealBtnClasses:
      "inline-flex items-center gap-2 bg-teal-500/10 hover:bg-teal-500/20 disabled:opacity-60 disabled:cursor-not-allowed border border-teal-500/30 hover:border-teal-500/60 text-teal-400 hover:text-teal-300 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all",
    rationaleAccent: "text-teal-400",
    scorePanelClasses:
      "bg-gradient-to-r from-teal-500/10 to-[#0D1422] border border-teal-500/25",
    scoreAccent: "text-teal-400",
  },

  // ── Cheat sheets ─────────────────────────────────────────────────────
  cheatSheets: [
    {
      emoji: "🧪",
      title: "Acid-Base Imbalances",
      description:
        "ABG interpretation matrix for all four imbalance types — respiratory/metabolic acidosis and alkalosis — with causes, clinical signs, and nursing interventions.",
      filename: "medsurg-acid-base.pdf",
    },
    {
      emoji: "⚡",
      title: "Electrolyte Imbalances",
      description:
        "Critical electrolyte derangements (K⁺, Na⁺, Ca²⁺, Mg²⁺, Phos) with EKG changes, IV administration safety rules, and priority nursing actions.",
      filename: "medsurg-electrolytes.pdf",
    },
    {
      emoji: "💓",
      title: "Critical Care Cardiac Rhythms",
      description:
        "Life-threatening dysrhythmias from sinus tachycardia to V-fib — rate, regularity, P-wave analysis, and ACLS-aligned nursing interventions.",
      filename: "medsurg-cardiac-rhythms.pdf",
    },
    {
      emoji: "🩺",
      title: "Endocrine Emergencies",
      description:
        "DKA vs. HHS comparison, thyroid storm, myxedema coma, Addisonian crisis, and SIADH — assessment priorities and emergency management.",
      filename: "medsurg-endocrine-emergencies.pdf",
    },
    {
      emoji: "🧠",
      title: "Acute Neuro Emergencies",
      description:
        "Ischemic vs. hemorrhagic stroke, increased ICP management (Monro-Kellie doctrine), status epilepticus, and spinal cord injury nursing priorities.",
      filename: "medsurg-neuro-emergencies.pdf",
    },
    {
      emoji: "🩸",
      title: "Shock States & Hemodynamics",
      description:
        "All four shock types (hypovolemic, distributive, obstructive, cardiogenic) with hemodynamic profiles, vasopressor choices, and fluid resuscitation protocols.",
      filename: "medsurg-shock-hemodynamics.pdf",
    },
    {
      emoji: "🧠",
      title: "Cranial Nerves: The 12 at a Glance",
      description:
        "Names, sensory/motor/both, main jobs, quick tests, mnemonics, and NCLEX red flags for all 12 cranial nerves.",
      filename: "CN1_Twelve_Nerves_at_a_Glance.pdf",
    },
    {
      emoji: "🩺",
      title: "Cranial Nerve Assessment: How to Test",
      description:
        "How to test each cranial nerve, what normal and abnormal look like, testing tips, and why a gag reflex is not a swallow screen.",
      filename: "CN2_Assessment_How_to_Test.pdf",
    },
    {
      emoji: "👁️",
      title: "Eyes and Face (CN III, IV, V, VI, VII)",
      description:
        "Eye movement, face sensation, eye palsies, Bell's palsy vs stroke, Bell's palsy eye care, and trigeminal neuralgia.",
      filename: "CN3_Eyes_and_Face_III_IV_V_VI_VII.pdf",
    },
    {
      emoji: "👂",
      title: "Hearing, Swallowing, Movement (CN VIII to XII)",
      description:
        "Hearing and balance, ototoxic drugs, Weber and Rinne, swallow and voice, uvula and tongue direction, shoulder shrug, and swallow safety.",
      filename: "CN4_Hearing_Swallowing_Movement_VIII_to_XII.pdf",
    },
  ],

  // ── Video ────────────────────────────────────────────────────────────
  video: {
    src: null, // coming soon
    description: "A focused walkthrough of the highest-yield adult med-surg clinical concepts.",
  },

  // ── Practice questions ───────────────────────────────────────────────
  questions: [
    {
      id: "ms-q1",
      topic: "Acid-Base Imbalances",
      stem: "A nurse is reviewing ABG results for a patient admitted with a narcotic overdose: pH 7.28, PaCO₂ 58 mmHg, HCO₃⁻ 24 mEq/L, SpO₂ 88%. Which interpretation and priority nursing intervention are correct?",
      options: [
        { letter: "A", text: "Metabolic acidosis — administer sodium bicarbonate IV" },
        { letter: "B", text: "Respiratory acidosis — administer naloxone and prepare for mechanical ventilation" },
        { letter: "C", text: "Respiratory alkalosis — apply a rebreathing mask" },
        { letter: "D", text: "Metabolic alkalosis — discontinue NG suctioning and replace chloride" },
      ],
      correct: "B",
    },
    {
      id: "ms-q2",
      topic: "Electrolyte Imbalances",
      stem: "A patient with a serum potassium of 6.4 mEq/L is placed on a cardiac monitor. Which ECG finding is the nurse most likely to observe first, and which medication should be prepared for immediate administration?",
      options: [
        { letter: "A", text: "Prominent U-waves; prepare oral potassium supplementation" },
        { letter: "B", text: "Peaked T-waves; prepare calcium gluconate for IV administration" },
        { letter: "C", text: "ST-segment depression; prepare magnesium sulfate IV" },
        { letter: "D", text: "Prolonged QT interval; prepare potassium chloride IV infusion" },
      ],
      correct: "B",
    },
    {
      id: "ms-q3",
      topic: "Critical Care Cardiac Rhythms",
      stem: "A patient in the ICU has the following rhythm strip: rate 32 bpm, regular rhythm, P-waves present and upright but not conducting to QRS, QRS complexes narrow and regular at their own independent rate of 32 bpm. The patient is diaphoretic and has a BP of 72/40 mmHg. What is the priority nursing action?",
      options: [
        { letter: "A", text: "Administer adenosine 6 mg IV rapid push and flush" },
        { letter: "B", text: "Initiate transcutaneous pacing and prepare atropine 1 mg IV" },
        { letter: "C", text: "Apply synchronized cardioversion at 100 joules" },
        { letter: "D", text: "Administer amiodarone 150 mg IV over 10 minutes" },
      ],
      correct: "B",
    },
    {
      id: "ms-q4",
      topic: "Endocrine Emergencies",
      stem: "A nurse is comparing two patients: Patient A has a blood glucose of 520 mg/dL, serum osmolality of 325 mOsm/kg, no ketones in urine, and is profoundly dehydrated. Patient B has a blood glucose of 490 mg/dL, serum osmolality of 298 mOsm/kg, positive urine and serum ketones, and arterial pH of 7.22. Which statement correctly differentiates their conditions and guides priority treatment?",
      options: [
        { letter: "A", text: "Both patients have DKA; priority for both is IV sodium bicarbonate to correct acidosis" },
        { letter: "B", text: "Patient A has HHS and Patient B has DKA; Patient A's priority is aggressive IV fluid resuscitation, while Patient B requires IV insulin infusion and fluids" },
        { letter: "C", text: "Patient A has DKA and Patient B has HHS; both require immediate IV insulin infusion as the first intervention" },
        { letter: "D", text: "Both patients have HHS; the primary differentiating intervention is starting a high-dose corticosteroid infusion" },
      ],
      correct: "B",
    },
    {
      id: "ms-q5",
      topic: "Acute Neuro Emergencies",
      stem: "A 68-year-old patient arrives in the ED with sudden-onset right-sided facial droop, right arm weakness, and expressive aphasia that started 1.5 hours ago. CT head is negative for hemorrhage. BP is 168/92 mmHg. Which nursing action is the highest priority?",
      options: [
        { letter: "A", text: "Administer labetalol IV to reduce BP to < 140/90 mmHg before tPA administration" },
        { letter: "B", text: "Facilitate rapid evaluation for IV alteplase (tPA) administration and prepare the infusion" },
        { letter: "C", text: "Elevate the head of the bed to 30–45 degrees and start heparin infusion" },
        { letter: "D", text: "Obtain a stat echocardiogram and hold all antihypertensive medications" },
      ],
      correct: "B",
    },
    {
      id: "ms-q6",
      topic: "Shock States & Hemodynamics",
      stem: "A nurse caring for a patient in septic shock notes: BP 78/44 mmHg despite 2 liters of 0.9% NS, HR 122 bpm, T 39.6°C, warm/flushed skin, serum lactate 5.2 mmol/L. Blood cultures have been drawn. Which bundle of interventions represents the correct 1-hour sepsis bundle priority sequence?",
      options: [
        { letter: "A", text: "Start broad-spectrum IV antibiotics → additional fluid bolus → start norepinephrine for MAP < 65 mmHg → recheck lactate" },
        { letter: "B", text: "Administer epinephrine IM → start corticosteroids → restrict IV fluids → obtain repeat blood cultures" },
        { letter: "C", text: "Start dopamine infusion → transfuse 2 units pRBCs → give IV furosemide → repeat chest X-ray" },
        { letter: "D", text: "Restrict fluids (patient is vasodilated) → start vasopressin → administer IV methylprednisolone → recheck ABG" },
      ],
      correct: "A",
    },
    {
      id: "ms-q7",
      topic: "Cranial Nerves: The 12 at a Glance",
      stem: "A nurse is assessing a patient 2 hours after a head injury. The right pupil is now fixed and dilated, and the left pupil reacts briskly to light. Which cranial nerve is involved, and what is the priority action?",
      options: [
        { letter: "A", text: "CN II (optic); recheck the pupils in 1 hour" },
        { letter: "B", text: "CN III (oculomotor); notify the provider immediately" },
        { letter: "C", text: "CN IV (trochlear); document and continue routine checks" },
        { letter: "D", text: "CN VI (abducens); apply an eye patch" },
      ],
      correct: "B",
    },
    {
      id: "ms-q8",
      topic: "Cranial Nerve Assessment: How to Test",
      stem: "A patient has a new left facial droop and slurred speech after a stroke. The gag reflex is intact and the patient asks for a drink of water. What should the nurse do?",
      options: [
        { letter: "A", text: "Give small sips of water because the gag reflex is intact" },
        { letter: "B", text: "Offer ice chips only" },
        { letter: "C", text: "Give thickened liquids per the standard diet" },
        { letter: "D", text: "Keep the patient NPO with aspiration precautions until a formal swallow screen is done" },
      ],
      correct: "D",
    },
    {
      id: "ms-q9",
      topic: "Eyes and Face (CN III, IV, V, VI, VII)",
      stem: "A patient arrives with a new right-sided facial droop. Which finding suggests a stroke rather than Bell's palsy?",
      options: [
        { letter: "A", text: "The patient can still wrinkle the forehead on both sides" },
        { letter: "B", text: "The patient cannot close the right eye completely" },
        { letter: "C", text: "The patient reports a change in taste on the front of the tongue" },
        { letter: "D", text: "The patient reports pain behind the right ear" },
      ],
      correct: "A",
    },
    {
      id: "ms-q10",
      topic: "Hearing, Swallowing, Movement (CN VIII to XII)",
      stem: "A nurse asks a patient to stick out the tongue. The tongue points to the left. What does this finding mean?",
      options: [
        { letter: "A", text: "Weakness of CN XII on the right side" },
        { letter: "B", text: "Weakness of CN XI on the left side" },
        { letter: "C", text: "Weakness of CN XII on the left side" },
        { letter: "D", text: "Weakness of CN X on the right side" },
      ],
      correct: "C",
    },
  ],

  // ── Credits ──────────────────────────────────────────────────────────
  featureKeyPrefix: "medsurg-explanation",

  // ── Score ────────────────────────────────────────────────────────────
  scorePerfectText: "Perfect score — excellent med-surg nursing knowledge!",

  // ── CTA ──────────────────────────────────────────────────────────────
  cta: {
    kind: "standard",
    heading: "Ready to go deeper on med-surg?",
    subtext:
      "Generate personalized NGN questions, get MAIA to explain any concept, or start a full pathway.",
  },
};

export default function MedSurgPage() {
  return <ClinicalHubPage config={config} />;
}
