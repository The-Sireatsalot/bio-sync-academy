import type { CheatSheet, HubQuestion } from "../components/ClinicalHubPage";

export const cardiovascularCheatSheets: CheatSheet[] = [
  {
    emoji: "❤️‍🔥",
    title: "ACE Inhibitors & ARBs",
    description: "RAAS blockade, pregnancy warnings, potassium and creatinine monitoring, and angioedema safety.",
    filename: "ACE_Inhibitors__ARBs_Cheat_Sheet.pdf",
    slug: "ace-inhibitors-arbs",
  },
  {
    emoji: "❤️",
    title: "Beta Blockers",
    description: "Beta-1 versus beta-2 effects, withdrawal warnings, masked hypoglycemia, and pulse/BP checks.",
    filename: "Beta_Blockers_Cheat_Sheet.pdf",
    slug: "beta-blockers",
  },
  {
    emoji: "💊",
    title: "Calcium Channel Blockers",
    description: "Dipines versus non-dipines, grapefruit interactions, edema, bradycardia, and nursing hold rules.",
    filename: "Calcium_Channel_Blockers_Cheat_Sheet.pdf",
    slug: "calcium-channel-blockers",
  },
  {
    emoji: "💧",
    title: "Loop & Thiazide Diuretics",
    description: "Kidney action sites, potassium loss, lithium toxicity, and essential diuretic safety checks.",
    filename: "Loop__Thiazide_Diuretics_Cheat_Sheet.pdf",
    slug: "loop-thiazide-diuretics",
  },
  {
    emoji: "🫀",
    title: "Potassium-Sparing Diuretics",
    description: "Potassium retention, hyperkalemia symptoms and ECG warnings, interactions, and monitoring priorities.",
    filename: "Potassium-Sparing_Diuretics_Cheat_Sheet.pdf",
    slug: "potassium-sparing-diuretics",
  },
];

export const cardiovascularQuestions: HubQuestion[] = [
  {
    id: "cardiovascular-ace-arbs",
    topic: "ACE inhibitors & ARBs",
    stem: "A patient with hypertension who takes losartan tells the nurse she has just learned she is 8 weeks pregnant. What is the nurse's priority action?",
    options: [
      { letter: "A", text: "Reassure her that ARBs are safe because they do not cause a dry cough." },
      { letter: "B", text: "Notify the provider now because the medication is contraindicated in pregnancy and must be reviewed." },
      { letter: "C", text: "Advise her to continue the medication until her next prenatal visit." },
      { letter: "D", text: "Tell her to double her water intake to protect the baby's kidneys." },
    ],
    correct: "B",
    rationale: "ACE inhibitors and ARBs carry a boxed warning for fetal harm and are contraindicated in pregnancy. The nurse reports the pregnancy to the provider right away so the medication can be changed.",
  },
  {
    id: "cardiovascular-beta-blockers",
    topic: "Beta blockers",
    stem: "A patient who has taken atenolol for 6 months says he feels great and plans to stop it today. Which response by the nurse is best?",
    options: [
      { letter: "A", text: "\"That's reasonable. You can stop once you feel well.\"" },
      { letter: "B", text: "\"Stopping suddenly can cause rebound high blood pressure, a fast heart rate, and chest pain, so please talk to your provider about tapering.\"" },
      { letter: "C", text: "\"You can cut the dose in half for a week and then stop.\"" },
      { letter: "D", text: "\"Stopping is safe as long as you check your pulse each day.\"" },
    ],
    correct: "B",
    rationale: "Abrupt withdrawal can cause rebound hypertension, severe tachycardia, angina, and sudden cardiac events. Beta blockers must be tapered under the provider's direction.",
  },
  {
    id: "cardiovascular-calcium-channel-blockers",
    topic: "Calcium channel blockers",
    stem: "A patient newly prescribed nifedipine asks if she can keep drinking a glass of grapefruit juice with breakfast. What should the nurse teach?",
    options: [
      { letter: "A", text: "\"Grapefruit juice is fine if you drink it 4 hours before the medication.\"" },
      { letter: "B", text: "\"Avoid grapefruit juice. It blocks the liver enzymes that break down the medication, so the drug can build up and cause low blood pressure.\"" },
      { letter: "C", text: "\"Grapefruit juice makes the medication weaker, so you will need a higher dose.\"" },
      { letter: "D", text: "\"Only drink grapefruit juice on days you skip your dose.\"" },
    ],
    correct: "B",
    rationale: "Grapefruit blocks the CYP3A4 enzymes that break down CCBs. The drug can accumulate, causing severe hypotension and toxicity.",
  },
  {
    id: "cardiovascular-loop-thiazide-diuretics",
    topic: "Loop & thiazide diuretics",
    stem: "A patient who takes lithium is started on hydrochlorothiazide. Which finding should the nurse report immediately?",
    options: [
      { letter: "A", text: "A mild, fine hand tremor that has been present since lithium was started." },
      { letter: "B", text: "Coarse hand tremors with vomiting and an unsteady gait." },
      { letter: "C", text: "Increased urination and thirst." },
      { letter: "D", text: "Mild nausea that improves when the medication is taken with food." },
    ],
    correct: "B",
    rationale: "Diuretics lower sodium, so the kidneys hold onto lithium and toxicity (above 1.5 mEq/L) can develop. Watch for coarse tremors, vomiting, and ataxia, and monitor lithium (0.6–1.2) and sodium levels.",
  },
  {
    id: "cardiovascular-potassium-sparing-diuretics",
    topic: "Potassium-sparing diuretics",
    stem: "A patient taking spironolactone has a potassium level of 5.9 mEq/L and reports muscle weakness. Which action should the nurse take?",
    options: [
      { letter: "A", text: "Give the scheduled dose and recheck the potassium level tomorrow." },
      { letter: "B", text: "Hold the dose, notify the provider, and place the patient on cardiac monitoring." },
      { letter: "C", text: "Give the dose with a glass of orange juice." },
      { letter: "D", text: "Give a potassium supplement to correct the weakness." },
    ],
    correct: "B",
    rationale: "A potassium above 5.0 mEq/L is hyperkalemia, which can cause dysrhythmias. Hold the dose, notify the provider, and monitor the ECG. Avoid potassium supplements and high-potassium foods like oranges.",
  },
];
