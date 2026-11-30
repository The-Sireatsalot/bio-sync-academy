import PageMeta from "../components/PageMeta";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Clock, Tag, Share2, BookOpen, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { BLOG_POSTS_BY_ID } from "../lib/blogPosts";
import { SITE_URL, SITE_NAME } from "../lib/routeMeta";

const POSTS: Record<string, {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  readTime: string;
  date: string;
  dateISO: string;
  content: string;
}> = {
  "nclex-delegation-guide": {
    id: "nclex-delegation-guide",
    title: "NCLEX Delegation Questions — How to Answer Every Time",
    excerpt:
      "Delegation questions are a guaranteed part of every NCLEX exam. Master the five rights of delegation, RN vs LPN vs UAP scope, and the exact framework that makes these questions predictable.",
    category: "NCLEX Prep",
    readTime: "8 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## Why Delegation Is Always on the NCLEX

Delegation questions appear on virtually every NCLEX-RN exam. They test whether you understand the legal and professional boundaries of nursing practice — not just what tasks exist, but who is legally allowed to perform them, and when.

The good news: delegation questions are highly systematic. Once you know the framework, you can answer them reliably — even for scenarios you have never seen before.

>>> Practice NCLEX delegation questions now in the [Bio-Sync question bank](/nclex) — filter by Management of Care to drill this category focused and fast.

---

## The Five Rights of Delegation

The National Council of State Boards of Nursing (NCSBN) defines five rights that must all be satisfied before delegation is appropriate. If any one is absent, delegation is unsafe.

- **Right task**: The task must be one that is appropriate to delegate — it is within the delegatee's scope and is not an activity that requires nursing judgment
- **Right circumstance**: The patient's condition must be stable and predictable; delegation is not appropriate for patients who are unstable or require ongoing assessment
- **Right person**: The delegatee must have the training, competency, and legal scope to perform the specific task in this setting
- **Right direction and communication**: The RN must give clear, specific, written or verbal instructions including the task, the patient, and expected outcomes
- **Right supervision**: The RN must monitor the delegated task, evaluate the outcome, and remain accountable for the outcome

**Critical concept**: The RN delegates the task, not the responsibility. The RN is always accountable for patient outcomes — even when the task is performed by someone else.

---

## Who Can Do What — Scope of Practice

This table is the core of every delegation question on the NCLEX.

| Task | RN | LPN / LVN | UAP / CNA |
|---|---|---|---|
| Initial assessment and nursing diagnosis | Yes | No | No |
| Ongoing assessment of stable patient | Yes | Limited (data collection only) | No |
| Medication administration (most routes) | Yes | Yes (varies by state) | No |
| IV push medications / blood products | Yes | No (most states) | No |
| Patient teaching (initial) | Yes | Reinforcement only | No |
| Wound assessment | Yes | No | No |
| Wound care (routine, stable) | Yes | Yes | No |
| Vital signs on stable patients | Yes | Yes | Yes |
| Bathing, grooming, feeding | Yes | Yes | Yes |
| Ambulation (stable patient) | Yes | Yes | Yes |
| Catheter insertion | Yes | Yes (most states) | No |
| Catheter care (routine) | Yes | Yes | Yes |
| Specimen collection (urine, stool) | Yes | Yes | Yes |
| Foley irrigation | Yes | Yes | No |
| Documentation of care provided | Yes | Yes | Yes (for tasks they performed) |

**Key rule for UAP / CNA**: They perform tasks — they do NOT assess, teach, or make clinical decisions. If the answer requires judgment, it is not a UAP task.

---

## LPN / LVN Scope — The Gray Zone

LPN/LVN scope is state-dependent, which is why NCLEX questions are written to the most common national standard. For NCLEX purposes:

- LPNs care for **stable, predictable** patients — not patients who are unstable, post-op in the first 24 hours, or who require complex nursing judgment
- LPNs may **reinforce** patient teaching but not initiate it
- LPNs may **collect data** but RNs perform the nursing assessment and diagnosis
- LPNs may administer most medications (oral, IM, subQ) but generally NOT IV push medications or blood products
- LPNs may perform wound care but NOT wound assessment

**NCLEX trap**: A stable, long-term post-op patient is different from a new post-op patient. A patient two days after routine knee replacement is stable. A patient four hours after coronary artery bypass is not.

---

## The NCLEX Delegation Decision Tree

When you see a delegation question, run through this sequence:

1. **Is the patient stable?** If not — the RN takes the task, no delegation
2. **Does the task require nursing judgment, assessment, or teaching?** If yes — RN only
3. **Is the task within the delegatee's legal scope in this setting?** If no — do not delegate
4. **Has the RN given clear direction?** If no — delegate only after providing instructions
5. **Will the RN supervise and evaluate the outcome?** Required regardless of answer above

---

## Prioritization Within Delegation — Which Answer Is Right When Two Are Correct?

NCLEX often presents two answers that both seem like appropriate delegation. Use these tiebreakers:

- **Most stable patient → UAP or LPN**: Delegate the most routine care to the appropriate person so the RN can focus on complex or unstable patients
- **Assessment always stays with RN**: If one option requires assessment and the other does not, the assessment goes to the RN
- **New or changing conditions always escalate to RN**: A patient whose condition is changing is no longer "stable" — pull that task back to the RN

---

## High-Yield NCLEX Delegation Scenarios

**Scenario 1 — Morning assignment**
"Which patient should the RN delegate to the LPN?"
A) A newly admitted patient with chest pain
B) A patient two days post-cholecystectomy with stable vital signs
C) A patient with a new tracheostomy requiring suctioning
D) A patient receiving a blood transfusion
Answer: B — Stable post-op patient appropriate for LPN. A requires assessment, C and D require RN-level monitoring.

**Scenario 2 — Task delegation**
"Which task is appropriate to delegate to the UAP?"
A) Teaching a diabetic patient to draw up insulin
B) Assessing a patient's wound site for signs of infection
C) Assisting a stable patient to ambulate to the bathroom
D) Monitoring a patient's IV site during blood product administration
Answer: C — Ambulation of a stable patient is a UAP task. All others require nursing judgment or RN scope.

**Scenario 3 — The RN must intervene**
"An LPN reports that a patient's blood pressure has dropped from 128/82 to 88/60. What is the RN's priority action?"
Answer: The RN goes to assess the patient immediately — this is a change in condition that requires RN assessment and judgment. Delegating further evaluation back to the LPN is incorrect.

>>> Ask [MAIA](/maia) to generate custom delegation scenarios for any patient population — post-op, cardiac, maternal-child, or psychiatric — and quiz you until the framework is automatic.

---

## The One Rule That Never Changes

No matter how the NCLEX frames a delegation question, one principle is constant: **the RN is always responsible for the outcome**. You can delegate a task. You cannot delegate accountability.

When in doubt, ask: does this task require me to think, judge, or teach? If yes — it stays with the RN.
    `,
  },
  "fluid-electrolytes-nursing": {
    id: "fluid-electrolytes-nursing",
    title: "Fluid and Electrolytes Nursing Guide — NCLEX Mastery",
    excerpt:
      "Fluid and electrolyte imbalances touch every body system and appear on nearly every NCLEX. This guide covers all six major electrolytes, IV fluid types, and the nursing priorities that get questions right.",
    category: "NCLEX Prep",
    readTime: "13 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## Why Fluid and Electrolytes Is Everywhere on the NCLEX

Fluid and electrolyte (F&E) questions do not belong to a single body system — they show up in cardiac, renal, respiratory, endocrine, neurological, and pediatric questions. Recognizing an electrolyte imbalance is often the first step to answering a completely different-seeming NCLEX question correctly.

The approach that works: learn the normal values, the critical symptoms, and the nursing priority for each electrolyte. Do not try to memorize every possible cause — understand the pattern.

>>> Use the [Bio-Sync clinical tools](/clinical) to look up reference ranges and run drug-electrolyte interaction checks as you study each imbalance below.

---

## Sodium (Na+) — Normal: 136–145 mEq/L

Sodium is the primary extracellular cation and the main regulator of extracellular fluid volume and osmolality. Sodium imbalances cause neurological symptoms because sodium determines how water moves across the blood-brain barrier.

**Hyponatremia (Na+ < 136 mEq/L)**

Causes: SIADH, excessive hypotonic IV fluids, heart failure, cirrhosis, excessive water intake

Signs and symptoms: Nausea, headache, confusion, lethargy, muscle cramps, seizures (severe)

Nursing priorities:
- Fluid restriction is first-line for dilutional hyponatremia
- Monitor neurological status — altered LOC is a red flag
- Hypertonic saline (3%) for severe symptomatic hyponatremia — administer slowly; too-rapid correction causes osmotic demyelination syndrome (central pontine myelinolysis)
- Never correct faster than 10–12 mEq/L per 24 hours

**Hypernatremia (Na+ > 145 mEq/L)**

Causes: Dehydration, diabetes insipidus, excessive sodium intake, inadequate water intake

Signs and symptoms: Thirst, restlessness, agitation, dry mucous membranes, seizures (severe)

Nursing priorities:
- Hypotonic fluids to replace free water (D5W, 0.45% NaCl)
- Correct slowly — too-rapid correction causes cerebral edema
- Monitor neurological status; seizure precautions for severe cases

---

## Potassium (K+) — Normal: 3.5–5.0 mEq/L

Potassium is the primary intracellular cation and is critical for cardiac and skeletal muscle function. Even small deviations from normal can cause dangerous dysrhythmias.

**Hypokalemia (K+ < 3.5 mEq/L)**

Causes: Diuretics (loop, thiazide), vomiting, diarrhea, NG suction, inadequate intake, corticosteroids

Signs and symptoms: Muscle weakness, fatigue, leg cramps, constipation, ECG changes (flattened T waves, U waves, ST depression)

Nursing priorities:
- Replace potassium — oral preferred if tolerated; IV for severe cases
- NEVER give IV potassium as IV push or undiluted — fatal dysrhythmia risk
- Maximum IV rate: 10–20 mEq/hour (40 mEq/hour only in ICU with continuous cardiac monitoring)
- Monitor ECG continuously for dysrhythmias
- Digoxin toxicity risk: hypokalemia potentiates digoxin — monitor patients on both

**Hyperkalemia (K+ > 5.0 mEq/L)**

Causes: Renal failure, ACE inhibitors, potassium-sparing diuretics, cell lysis (burns, crush injury, tumor lysis), acidosis

Signs and symptoms: Muscle weakness, paresthesia, peaked T waves on ECG, widened QRS, bradycardia, cardiac arrest

Nursing priorities:
- Continuous cardiac monitoring
- Calcium gluconate IV — immediate cardiac membrane stabilization (does not lower K+)
- Sodium bicarbonate — shifts K+ into cells
- Regular insulin + dextrose — shifts K+ into cells
- Kayexalate (sodium polystyrene sulfonate) — removes K+ from body via GI tract
- Dialysis for refractory hyperkalemia
- Hold all potassium-containing medications and IV fluids

**NCLEX pearl**: Peaked T waves + widened QRS = hyperkalemia until proven otherwise. This is a cardiac emergency.

---

## Calcium (Ca2+) — Normal: 8.5–10.5 mg/dL

Calcium affects neuromuscular excitability, cardiac conduction, and bone integrity. Low calcium = hypERexcitability (nerve firing with less stimulus). High calcium = hypOexcitability.

**Hypocalcemia (Ca2+ < 8.5 mg/dL)**

Causes: Hypoparathyroidism, vitamin D deficiency, pancreatitis, alkalosis, post-thyroidectomy (accidental parathyroid removal), massive blood transfusions (citrate binds calcium)

Signs and symptoms: Tingling (perioral, fingertips), muscle cramps, tetany, positive Trousseau's sign (carpal spasm with BP cuff inflated), positive Chvostek's sign (facial twitch with tap on facial nerve), laryngospasm, seizures

Nursing priorities:
- IV calcium gluconate for acute symptomatic hypocalcemia
- Seizure precautions; padded side rails
- Tracheostomy tray at bedside (laryngospasm risk)
- Oral calcium supplements + vitamin D for chronic cases
- Monitor post-thyroidectomy patients closely — first 24–48 hours highest risk

**Hypercalcemia (Ca2+ > 10.5 mg/dL)**

Causes: Hyperparathyroidism, malignancy (most common in hospitalized patients), prolonged immobility, excessive vitamin D, thiazide diuretics

Signs and symptoms: "Bones, groans, stones, and psychic moans" — bone pain, nausea/vomiting/constipation, kidney stones, confusion/depression, muscle weakness, polyuria, shortened QT interval

Nursing priorities:
- IV 0.9% NaCl (saline diuresis) — primary treatment
- Loop diuretics (furosemide) to promote calcium excretion
- Encourage mobility to prevent bone resorption
- Bisphosphonates for malignancy-related hypercalcemia
- Monitor cardiac rhythm (shortened QT = dysrhythmia risk)

---

## Magnesium (Mg2+) — Normal: 1.5–2.5 mEq/L

Magnesium is involved in neuromuscular function, cardiac rhythm, and hundreds of enzymatic reactions. It is frequently low in alcoholism, malnutrition, and GI losses.

**Hypomagnesemia (Mg2+ < 1.5 mEq/L)**

Causes: Alcoholism, malnutrition, GI losses (diarrhea, NG suction), proton pump inhibitors (long-term), loop diuretics

Signs and symptoms: Tremors, muscle cramps, hyperreflexia, dysrhythmias, seizures — symptoms similar to hypocalcemia (often coexist)

Nursing priorities: IV magnesium sulfate; seizure precautions; monitor DTRs during repletion

**Hypermagnesemia (Mg2+ > 2.5 mEq/L)**

Causes: Renal failure, excessive antacid/laxative use (Milk of Magnesia), iatrogenic (magnesium toxicity in eclampsia treatment)

Signs and symptoms: Flushing, nausea, decreased DTRs, hypotension, respiratory depression, cardiac arrest

Nursing priorities:
- Assess DTRs before every dose of IV magnesium
- Hold if DTRs are absent, RR < 12, or urine output < 25–30 mL/hr
- Antidote: calcium gluconate IV — always have at bedside

---

## Phosphorus (PO4) — Normal: 2.5–4.5 mg/dL

Phosphorus and calcium have an inverse relationship — when one rises, the other falls.

**Hypophosphatemia**: Associated with malnutrition, refeeding syndrome, antacid overuse. Causes muscle weakness, respiratory failure (diaphragm weakness), confusion.

**Hyperphosphatemia**: Associated with renal failure, hypoparathyroidism. Causes hypocalcemia (inverse relationship) — treat the resulting hypocalcemia.

---

## IV Fluid Types — Which to Use When

| Fluid | Tonicity | Contents | Primary Use |
|---|---|---|---|
| 0.9% NaCl (Normal Saline) | Isotonic | Na 154, Cl 154 | Volume replacement, hypercalcemia, before/after blood products |
| Lactated Ringer's (LR) | Isotonic | Na, K, Cl, Ca, lactate | Surgical patients, burns, trauma; do NOT use in renal failure (contains K) |
| D5W | Isotonic in bag; hypotonic in body | Dextrose 50g/L | Free water replacement, hypernatremia; NOT for volume expansion |
| 0.45% NaCl (half-normal saline) | Hypotonic | Na 77, Cl 77 | Cellular hydration, hypernatremia |
| 3% NaCl | Hypertonic | Na 513, Cl 513 | Severe symptomatic hyponatremia — ICU only, slow infusion |
| D5 0.45% NaCl | Hypertonic | Dextrose + half-normal saline | Maintenance fluids, hypovolemia with sodium needs |

**NCLEX rule**: Isotonic fluids expand intravascular volume. Hypotonic fluids hydrate cells. Hypertonic fluids pull fluid from cells into vasculature — use only for specific severe imbalances.

---

## NCLEX Application — Common Question Patterns

**Pattern 1 — Identify the imbalance from the ECG**
"A patient's ECG shows peaked T waves and widened QRS. What electrolyte imbalance does the nurse suspect?"
Answer: Hyperkalemia. The narrow answer: peaked T waves are the earliest sign; QRS widening indicates severe, life-threatening hyperkalemia.

**Pattern 2 — Prioritize the intervention**
"A patient with hypocalcemia is having muscle cramps and perioral tingling. What is the nurse's priority action?"
Answer: Administer IV calcium gluconate as ordered. Seizure precautions are also correct but the priority is correcting the deficit causing the active symptoms.

**Pattern 3 — Evaluate the teaching**
"A patient on furosemide says, 'I eat a banana every day for my potassium.' What is the nurse's best response?"
Answer: This indicates good understanding — bananas are high in potassium and appropriate dietary supplementation for patients on loop diuretics.

>>> Run a focused fluid and electrolytes block in the [NCLEX question bank](/nclex) — filter by Physiological Integrity to get a concentrated set of F&E questions. After each wrong answer, ask [MAIA](/maia) to walk you through the physiology.
    `,
  },
  "cardiac-medications-nursing": {
    id: "cardiac-medications-nursing",
    title: "Cardiac Medications Every Nurse Must Know",
    excerpt:
      "Antihypertensives, antiarrhythmics, heart failure drugs, and anticoagulants — this guide breaks down the cardiac pharmacology that fills med-surg floors and NCLEX exams alike.",
    category: "Clinical",
    readTime: "12 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## Cardiac Pharmacology in Clinical Practice

Cardiac medications are the most common drugs you will give as a nurse. On a typical medical-surgical unit, the majority of patients will be on at least one antihypertensive, one anticoagulant, or a heart failure regimen. On telemetry or ICU units, complex multi-drug cardiac regimens are the norm.

This guide organizes cardiac pharmacology into the five categories that drive both clinical practice and NCLEX questions: antihypertensives, antiarrhythmics, heart failure drugs, anticoagulants, and antiplatelet agents.

>>> Look up any cardiac drug's full profile — indications, interactions, monitoring parameters, and patient teaching — in the [Bio-Sync Drug Cards library](/drugs).

---

## Class 1: Antihypertensives

Hypertension is the most common chronic condition in adults. Nurses administer antihypertensives across every setting.

**ACE Inhibitors (-pril)**: Lisinopril, enalapril, ramipril
- Block conversion of angiotensin I to II → vasodilation + reduced aldosterone → lower BP
- First-line for hypertension, heart failure with reduced EF, diabetic nephropathy
- Key side effect: dry, non-productive cough (bradykinin accumulation) — 10–15% of patients
- Serious warning: angioedema (swelling of face/lips/throat) — discontinue immediately; can be fatal
- Hyperkalemia risk — avoid with potassium-sparing diuretics or potassium supplements unless closely monitored
- Contraindicated in pregnancy (fetotoxic in all trimesters)

**ARBs (-sartan)**: Losartan, valsartan, olmesartan
- Block angiotensin II receptors directly — same hemodynamic effect as ACE inhibitors
- Used when ACE inhibitor cough is intolerable
- Same hyperkalemia and pregnancy contraindication as ACE inhibitors
- No cough side effect (do not affect bradykinin)

**Calcium Channel Blockers (-dipine / diltiazem / verapamil)**: Amlodipine, nifedipine, diltiazem, verapamil
- Block calcium entry into vascular smooth muscle and cardiac cells
- Dihydropyridines (-dipine): primarily vasodilators → peripheral edema, reflex tachycardia
- Non-dihydropyridines (diltiazem, verapamil): also slow HR and AV conduction — do not use with beta-blockers (additive bradycardia risk)
- Key nursing: monitor HR and BP; assess for peripheral edema; grapefruit juice increases drug levels (avoid with felodipine, nifedipine)

**Beta-Blockers (-olol)**: Metoprolol, atenolol, carvedilol
- Reduce HR, contractility, and BP; see the full Beta Blocker Nursing Guide on this blog for complete details
- Hold if HR < 60 bpm; never stop abruptly

**Alpha-1 Blockers (-zosin)**: Prazosin, terazosin, doxazosin
- Block alpha-1 receptors → vasodilation; also used for BPH
- Orthostatic hypotension risk — first-dose hypotension effect; give at bedtime; rise slowly

---

## Class 2: Antiarrhythmics

| Class | Examples | Mechanism | Primary Use |
|---|---|---|---|
| IA | Quinidine, procainamide | Na channel block; prolongs QT | A-fib, V-tach |
| IB | Lidocaine, mexiletine | Na channel block (short) | V-tach, V-fib (IV) |
| IC | Flecainide, propafenone | Strong Na channel block | A-fib, SVT (no structural heart disease) |
| II | Beta-blockers | Beta-adrenergic blockade | Rate control, post-MI |
| III | Amiodarone, sotalol, dronedarone | K channel block; prolongs repolarization | A-fib, V-tach, V-fib |
| IV | Diltiazem, verapamil | Ca channel block | Rate control in A-fib |

**Amiodarone** — the most important antiarrhythmic for NCLEX and clinical practice:
- Used for atrial fibrillation, ventricular tachycardia, ventricular fibrillation
- Therapeutic range: 1–2.5 mcg/mL
- Major toxicities: pulmonary toxicity (most serious — monitor for new cough, dyspnea, CXR changes), hepatotoxicity (monitor LFTs), thyroid dysfunction (contains iodine — check TSH), corneal microdeposits (yellow-brown vision), photosensitivity (sunscreen required), peripheral neuropathy
- Half-life of 40–55 days — drug effects persist weeks after stopping
- NCLEX pearl: "Which side effect of amiodarone requires immediate notification?" → Pulmonary toxicity (cough, dyspnea, fever)

**Digoxin**:
- Positive inotrope (increases contractility) + negative chronotrope (slows HR)
- Used for heart failure with reduced EF and rate control in atrial fibrillation
- Therapeutic range: 0.5–2.0 ng/mL (narrower in elderly: 0.5–0.9)
- Toxicity: nausea, vomiting, visual disturbances (yellow-green halos), bradycardia, heart block
- Hypokalemia, hypomagnesemia, and hypercalcemia all potentiate toxicity
- Check apical pulse for 1 full minute before each dose; hold if < 60 bpm (adults)
- Antidote: Digibind (digoxin immune Fab)

---

## Class 3: Heart Failure Drugs

Heart failure with reduced ejection fraction (HFrEF) requires a specific combination of drug classes shown to reduce mortality.

**Guideline-directed medical therapy (GDMT) for HFrEF:**
- **ACE inhibitor or ARB**: Reduces afterload and prevents cardiac remodeling
- **Evidence-based beta-blocker** (carvedilol, metoprolol succinate, bisoprolol): Reduces HR and protects the heart from catecholamines; start low and titrate slowly
- **Mineralocorticoid receptor antagonist** (spironolactone, eplerenone): Reduces mortality; monitor for hyperkalemia
- **ARNI** (sacubitril/valsartan — Entresto): Combines ARB + neprilysin inhibitor; more effective than ACE inhibitor alone
- **SGLT2 inhibitor** (dapagliflozin, empagliflozin): Reduces hospitalizations and mortality regardless of diabetes status

**Diuretics for HF** (symptom management, not mortality benefit):
- **Loop diuretics** (furosemide, torsemide): First-line for fluid overload; monitor daily weight (report >2 lb gain), I&O, electrolytes
- **Thiazide diuretics**: Added for diuretic resistance
- **Spironolactone**: Potassium-sparing; used for its mortality benefit, not primarily for diuresis

**NCLEX nursing priorities for HF patients:**
- Daily weight at same time, same scale, same clothing — report gain > 2 lb/day or 5 lb/week
- Fluid restriction (typically 1.5–2 L/day)
- Sodium restriction (< 2 g/day)
- Elevate head of bed 30–45 degrees (reduces preload and orthopnea)
- Auscultate lung sounds for crackles (pulmonary edema)
- Monitor SpO2 and oxygen therapy

---

## Class 4: Anticoagulants

| Drug | Mechanism | Monitor | Antidote |
|---|---|---|---|
| Unfractionated heparin | Activates antithrombin III → blocks thrombin and Xa | PTT (therapeutic: 60–100 sec) | Protamine sulfate |
| Enoxaparin (Lovenox) | Low molecular weight heparin | Anti-Xa level (routine monitoring not required) | Protamine (partial) |
| Warfarin (Coumadin) | Blocks vitamin K-dependent factors (II, VII, IX, X) | INR (therapeutic: 2–3 most indications) | Vitamin K; FFP for acute reversal |
| Dabigatran (Pradaxa) | Direct thrombin inhibitor | No routine monitoring | Idarucizumab (Praxbind) |
| Rivaroxaban (Xarelto) | Direct Xa inhibitor | No routine monitoring | Andexanet alfa (partial) |
| Apixaban (Eliquis) | Direct Xa inhibitor | No routine monitoring | Andexanet alfa (partial) |

**Heparin nursing priorities:**
- Use the hospital heparin nomogram — do not adjust rates without the protocol
- Check PTT every 6 hours until therapeutic, then per protocol
- Assess for bleeding every shift: urine, stool, gums, bruising, IV sites
- HIT (Heparin-Induced Thrombocytopenia): platelet count drop of > 50% on days 5–10 of heparin — stop heparin immediately, use alternative anticoagulant

**Warfarin nursing priorities:**
- Interactions are extensive — nearly every new drug, food change, or illness affects INR
- Foods high in vitamin K (leafy greens) lower INR — teach patients to keep intake consistent, not to eliminate
- INR > 3 without bleeding: hold doses, notify provider
- INR > 5 or active bleeding: vitamin K; FFP for emergencies

>>> Practice anticoagulant and cardiac medication questions in the [NCLEX question bank](/nclex) — the pharmacology filter surfaces the highest-yield cardiac drug scenarios.

---

## Class 5: Antiplatelet Agents

| Drug | Mechanism | Primary Use | Key Nursing Point |
|---|---|---|---|
| Aspirin | Irreversibly inhibits COX → reduced thromboxane A2 | ACS, post-MI, stroke prevention | Give with food; hold 7 days before surgery |
| Clopidogrel (Plavix) | ADP receptor blocker | Post-stent, ACS, stroke | Avoid PPIs (especially omeprazole) — reduce effectiveness; hold 5 days before surgery |
| Ticagrelor (Brilinta) | ADP receptor blocker (reversible) | ACS, post-stent | Do NOT give aspirin > 100 mg/day with ticagrelor — reduces effectiveness |
| Prasugrel (Effient) | ADP receptor blocker | ACS with PCI | Contraindicated in patients with prior TIA or stroke |
| Abciximab / eptifibatide (GP IIb/IIIa inhibitors) | Block platelet aggregation | PCI procedures | IV use only; monitor for bleeding and thrombocytopenia |

**Dual antiplatelet therapy (DAPT)**: After coronary stent placement, patients take aspirin + a P2Y12 inhibitor (clopidogrel, ticagrelor, or prasugrel) for at least 12 months. The NCLEX will test whether you can identify what happens if this therapy is stopped prematurely — stent thrombosis, a life-threatening complication.

---

## The Cardiac Nursing Assessment Every Shift

Regardless of which cardiac drugs the patient is on, these assessment priorities apply:

- Apical pulse for 1 full minute before beta-blockers or digoxin
- BP before antihypertensives (hold if systolic < 90 mmHg)
- Daily weight (same time, scale, and clothing) for HF patients
- Lung sounds for crackles, JVD, peripheral edema
- ECG rhythm for patients on antiarrhythmics
- Electrolytes: K+ and Mg2+ for patients on diuretics, digoxin, or antiarrhythmics
- Bleeding assessment for all patients on anticoagulants
    `,
  },
  "nclex-priority-questions": {
    id: "nclex-priority-questions",
    title: "How to Answer NCLEX Priority Questions — The Complete Framework",
    excerpt:
      "Priority questions are the most common source of failure on the NCLEX-RN. This guide gives you the exact decision-making framework — ABCs, Maslow, and clinical judgment — to answer them correctly every time.",
    category: "NCLEX Prep",
    readTime: "9 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## Priority Questions Are the NCLEX's Core Test

Prioritization is not one NCLEX category — it is woven through every question. "Which patient do you see first?" "Which action is the priority?" "Which finding requires immediate attention?" These are all priority questions, and they account for a substantial portion of every NCLEX-RN exam.

The students who fail the NCLEX are often the ones who knew the content but couldn't apply it to decide what matters most in the moment. This guide gives you a systematic framework to answer these questions — not by guessing, but by applying clinical reasoning in a predictable sequence.

>>> Drill priority questions right now in the [NCLEX question bank](/nclex). After each one you miss, open [MAIA](/maia) and ask it to walk you through why the correct answer takes priority.

---

## The Master Framework — Three Levels

Priority questions are answered by applying three frameworks in sequence. Move through them in order — stop when you have an answer.

**Level 1: Is there an immediate threat to life?**
- Airway, Breathing, Circulation (ABCs) — this is always the first filter
- If any patient has an airway obstruction, respiratory failure, or hemodynamic collapse — that patient is first, every time

**Level 2: Which physiological need is most urgent?**
- Maslow's Hierarchy — Physiological > Safety > Love/Belonging > Esteem > Self-Actualization
- Among physiological needs: oxygenation > circulation > fluid/electrolytes > nutrition > elimination

**Level 3: Which problem is actual vs. potential?**
- An existing problem takes priority over a potential problem
- Exception: a potential problem with catastrophic, irreversible consequences (airway) may still be first

---

## The ABCs in Practice

The ABCs are not just a framework — they are a legal standard of nursing care. When you see a patient assignment question on the NCLEX, the patient with the most compromised airway, breathing, or circulation is always first.

**Airway comes before everything:**
- An unconscious patient who cannot protect their airway — first
- Anaphylaxis with throat swelling — first
- Patient post-neck surgery with stridor and increasing anxiety — first

**Breathing priority examples:**
- SpO2 of 84% on room air — first
- Patient in respiratory distress, RR 30, tripod positioning — first
- New onset of severe dyspnea in a post-op patient — first (pulmonary embolism until proven otherwise)

**Circulation priority examples:**
- BP 70/40 with cool, clammy skin — first
- Rapid heart rate, weak pulses, decreased LOC — first
- Active chest pain radiating to the jaw — first

---

## Maslow's Hierarchy — The Second Filter

Once you confirm no immediate ABC threat, use Maslow's hierarchy to rank competing physiological needs.

**Physiological needs first:** oxygen, circulation, fluid balance, pain management, nutrition, elimination. These always come before psychological, social, or self-actualization needs.

**Safety needs second:** fall prevention, medication safety, infection control, suicide risk, injury prevention.

**Social/emotional needs last (on NCLEX):** loneliness, belonging, esteem, spiritual needs — these are real and important clinically, but on a priority question, they never outrank physiological or safety concerns.

**Common NCLEX application:**
"A nurse has four patients. Which should be assessed first?"
A) A patient who is anxious about going home tomorrow
B) A patient with a blood glucose of 340 mg/dL
C) A patient who requests pain medication (reports 4/10 pain)
D) A patient with a potassium level of 2.8 mEq/L
Answer: D — Hypokalemia of 2.8 is a physiological safety emergency (cardiac dysrhythmia risk). Blood glucose of 340 is serious but less immediately life-threatening than severe hypokalemia. The anxious patient and the pain patient are lower priority.

---

## Actual vs. Potential — The Third Filter

When two physiological problems compete at the same level of Maslow, choose the actual problem over the potential one.

**Actual problem**: The patient currently has this condition.
**Potential problem**: The patient is at risk for this condition.

Example: A patient with an actual SpO2 of 88% takes priority over a patient at risk for atelectasis post-operatively.

**Critical exception**: When a potential problem carries catastrophic, immediate, and irreversible consequences — it may still come first.
Example: A patient three hours post-thyroidectomy who is anxious and clearing their throat repeatedly should be assessed first over a patient with actual pain of 6/10. The potential airway emergency (hematoma, tetany, laryngospasm) is more dangerous than the existing moderate pain.

---

## Which Patient Do You See First — The Systematic Approach

When presented with four patients, run through this checklist:

1. Eliminate any patient who is stable, chronic, or improving
2. Flag any patient with an acute change in condition
3. Apply ABCs — any patient with airway, breathing, or circulation compromise is first
4. Among the remaining patients, apply Maslow
5. Actual > Potential (with exceptions for catastrophic potential)

**Common traps on NCLEX priority questions:**

- **New symptoms > chronic symptoms**: A patient with COPD and their usual baseline cough is less urgent than a patient with new onset confusion
- **Post-op complications**: Watch for early signs of internal bleeding (restlessness, tachycardia, decreasing BP), pulmonary embolism (sudden dyspnea, pleuritic chest pain), and compartment syndrome (severe pain out of proportion, paresthesia, pulselessness)
- **Abnormal lab + symptoms = always urgent**: A potassium of 2.9 in an asymptomatic patient vs. a potassium of 2.9 in a patient with muscle weakness and ECG changes — the symptomatic patient is more urgent

---

## Priority of Actions — What to Do First

Beyond "which patient first," the NCLEX asks what action to take first for an individual patient.

**Assess before intervene** (almost always):
The nurse assesses before implementing an intervention — unless the situation is immediately life-threatening and the intervention is the standard response (e.g., cardiac arrest → start CPR).

**Call for help before abandoning assessment** (in emergencies):
Use the call light or code button without leaving the patient when possible.

**Position before everything else in respiratory distress:**
Sitting up (high Fowler's) before any medication or oxygen delivery in a dyspneic patient improves respiratory mechanics immediately.

**Establish IV access before administration:**
For acute cardiac events, IV access is a prerequisite to any drug administration.

---

## The Safe Answer Principles

When you are stuck between two answers on a priority question, these principles help you choose:

- **More assessment is almost always correct over immediate intervention** (unless life-threatening situation)
- **Call the provider** is usually wrong as a first action — unless you've already assessed and found an emergency
- **Do not give a medication without first assessing the finding** that makes it appropriate
- **Delegate stable to UAP/LPN; complex/unstable to RN**
- **The most physiologically dangerous answer is usually the priority**

>>> Try a timed priority question block on [NCLEX practice](/nclex) — set the filter to Management of Care and run 30 questions. The time pressure simulates the real exam and helps you apply the framework automatically.

---

## Summary — The Decision Order

When you see a priority NCLEX question, run this sequence in under 30 seconds:

1. Is there an ABC emergency? → First
2. Who has the most urgent physiological need? (Maslow) → Next
3. Actual vs. potential problem → Tiebreaker
4. Among tied options: new > chronic, symptomatic > asymptomatic, more dangerous > less dangerous
5. When stuck: assess before intervene; RN for complex; UAP for routine

This framework works for every priority question format — single-patient, multiple-patient assignment, action priority, and delegation. Practice it until it is automatic.
    `,
  },
  "ace-inhibitor-nursing": {
    id: "ace-inhibitor-nursing",
    title: "ACE Inhibitor Nursing Considerations — Complete Guide",
    excerpt:
      "ACE inhibitors are first-line for hypertension, heart failure, and diabetic nephropathy. This guide covers mechanism, the dry cough and angioedema warnings, hyperkalemia risk, and every NCLEX-tested nursing consideration.",
    category: "Clinical",
    readTime: "9 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## ACE Inhibitors — Why Every Nurse Needs to Know Them

ACE inhibitors are among the most prescribed medications in the world. They are first-line therapy for hypertension, heart failure with reduced ejection fraction, and diabetic nephropathy. They reduce mortality in post-MI patients. In most cardiac and medical-surgical units, the majority of patients are on one.

They are also among the most tested drug classes on the NCLEX — particularly their side effects, contraindications, and patient teaching requirements.

>>> View complete ACE inhibitor drug profiles — indications, interactions, lab monitoring, and patient teaching summaries — in the [Bio-Sync Drug Cards library](/drugs).

---

## Mechanism of Action

ACE inhibitors block the angiotensin-converting enzyme (ACE), which normally converts angiotensin I (inactive) to angiotensin II (active vasoconstrictor).

**The cascade ACE inhibitors interrupt:**
Renin → Angiotensin I → (ACE) → Angiotensin II → Vasoconstriction + Aldosterone release → Sodium retention + Hypertension

By blocking this step, ACE inhibitors:
- Decrease angiotensin II → vasodilation → lower blood pressure
- Decrease aldosterone release → less sodium and water retention → lower blood pressure and reduced preload
- Decrease aldosterone → potassium retention (hyperkalemia risk)
- Accumulate bradykinin (not broken down when ACE is blocked) → dry cough, angioedema

Understanding this cascade explains every major side effect and contraindication of ACE inhibitors.

---

## Drug Reference Table

| Drug | Brand | Typical Dose | Notes |
|---|---|---|---|
| Lisinopril | Prinivil, Zestril | 10–40 mg/day | Most commonly prescribed; once daily |
| Enalapril | Vasotec | 5–40 mg/day (PO); 1.25–5 mg q6h (IV) | IV form available for hypertensive emergencies |
| Ramipril | Altace | 2.5–10 mg/day | Strong evidence in post-MI mortality reduction |
| Captopril | Capoten | 25–150 mg BID-TID | Short-acting; give 1 hour before meals (food reduces absorption) |
| Benazepril | Lotensin | 10–40 mg/day | Once or twice daily |
| Fosinopril | Monopril | 10–40 mg/day | Dual elimination (hepatic + renal) — useful in CKD |
| Quinapril | Accupril | 10–80 mg/day | |

---

## Indications

- **Hypertension**: First-line or second-line depending on comorbidities; especially preferred with diabetes or CKD
- **Heart failure with reduced EF (HFrEF)**: Reduce afterload and prevent cardiac remodeling; mortality benefit proven
- **Post-MI**: Started within 24 hours of STEMI in stable patients; reduces mortality and left ventricular remodeling
- **Diabetic nephropathy**: Reduce proteinuria and slow progression of kidney disease, independent of BP effect
- **Chronic kidney disease**: Renoprotective even without diabetes

---

## Pre-Administration Assessment

Before every dose of an ACE inhibitor:

**Check blood pressure**: Hold and notify provider if systolic BP < 90 mmHg. ACE inhibitors cause vasodilation — giving them to a hypotensive patient can cause cardiovascular collapse.

**Check renal function**: ACE inhibitors reduce efferent arteriole constriction in the kidney (another angiotensin II action). This is protective long-term but causes an initial rise in serum creatinine. A rise of up to 30% above baseline in the first 2–4 weeks is expected and acceptable. Greater rises or rising creatinine after initial stabilization = notify provider.

**Check potassium**: Baseline K+ before starting; recheck 1–2 weeks after initiation and with any dose change. ACE inhibitors cause potassium retention via aldosterone suppression.

**Assess for known contraindications** (see below before giving the first dose).

---

## Side Effects and Adverse Reactions

**Dry, non-productive cough** — 10–15% of patients
- Caused by bradykinin accumulation — bradykinin is a pro-inflammatory peptide not broken down when ACE is blocked
- Onset: days to weeks after starting therapy
- Management: Switch to an ARB (-sartan) — same hemodynamic profile, no bradykinin effect, no cough
- NCLEX pearl: "A patient on lisinopril develops a persistent dry cough. What is the nurse's priority action?" → Notify the provider; the cough is an expected side effect, but the medication may need to be changed.

**Hyperkalemia**
- Aldosterone suppression → potassium retention → hyperkalemia, especially with concurrent use of potassium supplements, potassium-sparing diuretics (spironolactone), or NSAIDs
- Monitor K+ levels regularly; educate patients to avoid potassium salt substitutes

**First-dose hypotension**
- Most pronounced with the first dose, especially in volume-depleted patients
- Give first dose at bedtime; instruct patient to rise slowly
- More common with captopril (short-acting) and in patients on diuretics

**Angioedema** — rare but life-threatening
- Sudden swelling of the face, lips, tongue, larynx, or GI tract
- Not dose-related; can occur after years of therapy with no prior reaction
- Cause: bradykinin accumulation causing vascular permeability
- Action: Stop ACE inhibitor immediately; administer epinephrine + antihistamines + corticosteroids as ordered; prepare for intubation if airway is compromised
- ACE inhibitor is permanently contraindicated in this patient — do not rechallenge; do not switch to another ACE inhibitor; ARB is generally avoided for 6–12 months as some cross-reactivity exists

**Elevated creatinine / acute kidney injury**
- A rise up to 30% above baseline in first 2–4 weeks is acceptable and expected (loss of angiotensin II effect on efferent arteriole)
- Rises beyond 30%, or any rise in a patient with bilateral renal artery stenosis = discontinue and notify provider immediately
- ACE inhibitors are contraindicated in bilateral renal artery stenosis — they cause acute, severe renal failure in this setting

---

## Contraindications

**Absolute contraindications:**
- Pregnancy — ACE inhibitors are fetotoxic in all trimesters (cause renal agenesis, oligohydramnios, and fetal death). Category D in second/third trimester; Category C in first trimester but generally avoided entirely.
- Prior angioedema from any ACE inhibitor
- Bilateral renal artery stenosis

**Use with caution:**
- Hyperkalemia (K+ > 5.0 mEq/L)
- Severe renal impairment (CrCl < 30 mL/min — dose adjustment required)
- Concurrent use of potassium-sparing diuretics, ARBs, or direct renin inhibitors (aliskiren)

---

## Patient Teaching

- **Take at the same time each day** for consistent blood pressure control
- **Rise slowly** from lying or sitting position — orthostatic hypotension, especially with first dose
- **Do not stop abruptly** without consulting the provider — rebound hypertension can occur
- **Report immediately**: swelling of face, lips, tongue, or throat (angioedema — stop the medication and call 911); persistent dry cough (may require medication change)
- **Avoid NSAIDs** (ibuprofen, naproxen) — reduce antihypertensive effect and worsen renal function
- **Avoid potassium supplements and salt substitutes** unless directed by provider (potassium chloride salt substitutes can cause hyperkalemia)
- **Women of childbearing age**: Use reliable contraception; notify provider immediately if pregnancy occurs
- **Blood pressure monitoring**: Check BP weekly until stable; know target values

---

## Drug Interactions

| Interacting Drug / Substance | Effect | Action |
|---|---|---|
| Potassium supplements / salt substitutes | Hyperkalemia | Avoid unless provider-directed; monitor K+ |
| Potassium-sparing diuretics (spironolactone) | Hyperkalemia | Monitor K+ closely; combination used intentionally in HF |
| NSAIDs (ibuprofen, naproxen, indomethacin) | Reduce antihypertensive effect; worsen renal function | Educate patient to avoid; consider acetaminophen |
| Lithium | Increased lithium levels (ACE inhibitors reduce renal lithium clearance) | Monitor lithium levels closely |
| ARBs | Combination therapy increases hyperkalemia and renal impairment risk | Generally avoided; may be used in select HF cases |
| Aliskiren (direct renin inhibitor) | Dual RAAS blockade — increased hyperkalemia, hypotension, renal impairment | Contraindicated in diabetic patients |

---

## NCLEX Question Patterns

**Pattern 1 — Side effect identification**
"A patient started lisinopril 6 weeks ago. They now report a persistent dry cough that started 2 weeks ago. What is the nurse's priority action?"
Answer: Notify the provider — this is a classic ACE inhibitor side effect (bradykinin-mediated cough). The patient may need to be switched to an ARB.

**Pattern 2 — Contraindication recognition**
"A nurse reviews orders for a pregnant patient at 22 weeks gestation. The orders include lisinopril 10 mg daily. What is the nurse's first action?"
Answer: Hold the medication and notify the provider — ACE inhibitors are contraindicated in pregnancy.

**Pattern 3 — Angioedema emergency**
"A patient on enalapril calls the nurse to report sudden swelling of the tongue and difficulty swallowing. What is the priority action?"
Answer: Stop the medication, stay with the patient, call for help, prepare for airway emergency. Administer epinephrine as ordered. This is angioedema — a life-threatening reaction.

>>> Practice ACE inhibitor and pharmacology questions in the [NCLEX question bank](/nclex) — the Clinical Decision Making filter includes the highest-yield adverse reaction and contraindication scenarios.
    `,
  },
  "nclex-mental-health-nursing": {
    id: "nclex-mental-health-nursing",
    title: "NCLEX Mental Health Nursing — Key Concepts and Practice Questions",
    excerpt:
      "Mental health questions make up 6–12% of the NCLEX. This guide covers therapeutic communication, priority safety assessments, psychiatric medications, and the therapeutic milieu concepts you need to pass.",
    category: "NCLEX Prep",
    readTime: "11 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## Mental Health on the NCLEX — More Than You Think

Mental health nursing accounts for 6–12% of the NCLEX-RN. But the real number is higher, because therapeutic communication, safety assessment, and mental health medication questions are embedded throughout clinical questions in every specialty. An oncology patient in distress, a post-op patient refusing treatment, a pediatric patient with concerning behavior — these are all mental health questions.

The students who master this content often gain an edge of 5–15 questions over those who skip it.

>>> Use [MAIA](/maia) to practice therapeutic communication scenarios — type "Play the role of a patient with schizophrenia who is hearing voices. I'll practice therapeutic responses." MAIA will give you immediate feedback on each response.

---

## Therapeutic Communication — The Foundation

Therapeutic communication is the most tested mental health concept on the NCLEX. It is not about saying the perfect thing — it is about avoiding the specific communication barriers that NCLEX always marks wrong.

**Techniques that are ALWAYS therapeutic:**
- **Open-ended questions**: "Tell me more about that." "What has that been like for you?"
- **Reflection**: Restating what the patient said to confirm understanding: "It sounds like you've been feeling overwhelmed."
- **Clarification**: "I'm not sure I understand — can you tell me more?"
- **Silence**: Sitting quietly and allowing the patient time to process or speak
- **Focusing**: Redirecting to the most important issue: "Let's talk more about what you said about feeling unsafe."
- **Active listening**: Making eye contact, facing the patient, nodding — nonverbal engagement

**Responses that are NEVER therapeutic (and almost never correct on NCLEX):**
- **False reassurance**: "Everything will be fine." "I'm sure it's not that serious." → This dismisses the patient's feelings
- **Giving advice**: "If I were you, I would..." → Takes away patient autonomy
- **Defending the healthcare team**: "Your doctor knows what they're doing." → Invalidates concern and shuts down communication
- **Closed questions**: Questions answerable with yes/no → Close off conversation
- **Minimizing**: "At least you have your health." "Others have it worse." → Dismisses feelings
- **Changing the subject**: Moving to a different topic when the patient is expressing distress
- **Why questions**: "Why did you do that?" → Puts patient on the defensive

**NCLEX pattern**: When two answers seem therapeutic, ask which one keeps the conversation open and validates the patient's feelings without directing them toward a specific outcome.

---

## Safety Priority — Always First in Psychiatric Settings

Before any therapeutic communication can happen, the nurse must assess safety. On the NCLEX, a patient's safety needs always come before their psychological comfort.

**Suicide risk assessment:**
- Ask directly: "Are you thinking about harming yourself or ending your life?" Asking does NOT increase suicide risk — this is a proven, common NCLEX teaching point
- Assess the SAD PERSONS scale components: Sex, Age, Depression, Previous attempt, Ethanol use, Rational thinking loss, Social support lacking, Organized plan, No spouse, Sickness
- Highest risk: male, older adult, previous attempt, specific organized plan, access to means, hopelessness
- Immediate safety: remove sharps, ligature risks, toxic substances; 1:1 observation as ordered; do not leave alone

**Homicide / harm to others:**
- Duty to warn (Tarasoff ruling): If a patient makes a specific, credible threat against an identifiable person, the nurse has a legal and ethical duty to notify authorities and potentially the threatened party — even if it means breaching confidentiality
- Assess for command hallucinations: Is the patient hearing voices telling them to harm someone?

**Restraints — last resort:**
- Try de-escalation, verbal redirection, reduced stimuli, medication first
- Restraints require a provider order with specific time limits (typically 4 hours for adults, 2 hours for ages 9–17, 1 hour for children under 9)
- Check patient every 15 minutes; offer fluids, ROM exercises, toileting every 2 hours
- Document thoroughly: behavior that necessitated restraint, alternatives tried, patient response

---

## Key Psychiatric Disorders — NCLEX Priorities

**Schizophrenia:**
- Positive symptoms: hallucinations (most common: auditory), delusions, disorganized thought, agitation
- Negative symptoms: flat affect, alogia (poverty of speech), anhedonia, avolition, social withdrawal
- Nursing priority: Safety during command hallucinations. Do not argue with or reinforce delusions — redirect to reality without directly confronting. "I understand you believe that, but I see it differently."
- Medications: First-generation (typical) antipsychotics (haloperidol, chlorpromazine); second-generation (atypical) antipsychotics (risperidone, olanzapine, quetiapine, clozapine)

**Bipolar Disorder:**
- Manic episode priority: Safety, nutrition, hydration, sleep. Patients in mania may not eat, drink, or sleep. Provide finger foods and fluids during activities.
- Lithium for long-term mood stabilization — narrow therapeutic window (0.6–1.2 mEq/L); toxicity at levels > 1.5 mEq/L
- Lithium toxicity signs: coarse hand tremor, nausea/vomiting, confusion, ataxia, seizures
- Lithium requires adequate sodium and fluid intake — dehydration and low-sodium diets dramatically increase toxicity risk

**Major Depressive Disorder:**
- Highest suicide risk: when depression begins to lift (patient has regained energy but hopelessness may persist)
- Antidepressants take 2–6 weeks for full effect — teach this to prevent non-adherence
- SSRIs (fluoxetine, sertraline, escitalopram): most common first-line; serotonin syndrome risk if combined with MAOIs, triptans, tramadol
- MAOIs (phenelzine, tranylcypromine): tyramine restriction required (aged cheese, cured meats, red wine, beer); 14-day washout before switching to SSRI

**Anxiety Disorders:**
- Short-term anxiolytics: benzodiazepines (lorazepam, alprazolam) — do not stop abruptly (withdrawal seizures); fall risk
- Long-term management: SSRIs, SNRIs, buspirone (non-sedating, no dependence — takes 2–4 weeks for effect)
- PTSD: Prazosin for nightmares; trauma-informed communication approach (choice, collaboration, transparency)

**Personality Disorders:**
- Borderline PD: Splitting (idealization then devaluation of staff) — team consistency and limit-setting are key
- Antisocial PD: Do not be manipulated; set firm, consistent limits; document all interactions

---

## Psychiatric Medications — High-Yield NCLEX Summary

**Antipsychotics — Extrapyramidal Side Effects (EPS):**

| EPS Type | Description | Time of Onset | Treatment |
|---|---|---|---|
| Acute dystonia | Sudden, painful muscle spasm (neck, eyes) | Hours to days | Benztropine or diphenhydramine IM/IV |
| Akathisia | Restlessness, inability to sit still | Days to weeks | Dose reduction; propranolol; benzodiazepine |
| Parkinsonism | Tremor, rigidity, bradykinesia, shuffling gait | Weeks | Benztropine; amantadine |
| Tardive dyskinesia | Involuntary repetitive movements (lips, tongue, face) | Months to years | Discontinue or reduce antipsychotic; may be irreversible |

**Neuroleptic Malignant Syndrome (NMS)** — life-threatening emergency:
- Signs: High fever (> 104°F), severe muscle rigidity, altered consciousness, autonomic instability (labile BP, diaphoresis)
- Action: Stop antipsychotic immediately; supportive care; dantrolene and bromocriptine may be used
- Differentiate from serotonin syndrome: NMS = rigidity + slower onset; serotonin syndrome = clonus (muscle tremor/twitching) + faster onset

**Clozapine (Clozaril)** — special monitoring:
- Reserved for treatment-resistant schizophrenia
- Risk: agranulocytosis (life-threatening drop in white blood cells)
- Required: weekly CBC for first 6 months, then biweekly — patients must be enrolled in the REMS program
- Teach patient: report immediately if they develop fever, sore throat, mouth sores

**Lithium monitoring:**
- Draw trough level (12 hours after last dose) — therapeutic 0.6–1.2 mEq/L
- Recheck levels 5–7 days after any dose change
- Baseline and ongoing: BUN, creatinine (lithium is renally excreted), thyroid function (can cause hypothyroidism), CBC

---

## The Therapeutic Milieu

Inpatient psychiatric units are structured environments designed to promote therapeutic healing. NCLEX tests whether you understand milieu principles.

- **Safety first**: Remove all items that can be used for self-harm or harm to others upon admission
- **Structure and routine**: Predictable schedules reduce anxiety and increase sense of control
- **Patient autonomy within limits**: Involve patients in their care planning; provide choices where safe to do so
- **Group therapy**: Social learning, normalization of experiences, peer support
- **Least restrictive environment**: Use the minimum level of restriction necessary to maintain safety

**NCLEX application**: "A patient with severe depression is admitted to a psychiatric unit. Which nursing action is the priority on admission?"
Answer: Complete a thorough safety assessment, including searching belongings for any potentially harmful objects and assessing suicide ideation. All other interventions — medication, group therapy, therapeutic communication — come after safety is established.

---

## NCLEX Mental Health Question Patterns

**Pattern 1 — Therapeutic response**
"A patient says, 'Nobody cares whether I live or die.' What is the nurse's best response?"
A) "I'm sure that's not true — your family loves you."
B) "You're feeling like no one cares about you?"
C) "Let's focus on the positive things in your life."
D) "Have you thought about hurting yourself?"
Answer: D — This is a suicide screening situation. The nurse must directly assess for suicidal ideation. B is therapeutic but misses the safety priority. A is false reassurance. C changes the subject.

**Pattern 2 — Medication priority**
"A patient on clozapine develops a fever of 101.8°F and reports a sore throat. What is the nurse's priority action?"
Answer: Hold the medication and notify the provider immediately. These are signs of agranulocytosis — a potentially fatal side effect of clozapine that requires immediate CBC and medical evaluation.

**Pattern 3 — Milieu management**
"An inpatient psychiatric patient demands to keep their belt. What is the nurse's best response?"
Answer: Explain that the policy requires all items that could be used for self-harm to be secured, and offer to store the belt safely. Do not negotiate on safety items; maintain limits clearly and without arguing.

>>> Run a focused mental health block in the [NCLEX question bank](/nclex) — filter by Psychosocial Integrity to get a concentrated set of psychiatric nursing scenarios. Review each answer with [MAIA](/maia) to build the clinical reasoning behind the correct responses.
    `,
  },
  "beta-blocker-nursing-guide": {
    id: "beta-blocker-nursing-guide",
    title: "Beta Blocker Nursing Considerations — Complete Guide",
    excerpt:
      "Beta blockers are among the most prescribed cardiac drugs in the world — and one of the most tested on the NCLEX. This complete guide covers mechanism, assessment, side effects, patient teaching, and every nursing consideration nurses need to know.",
    category: "Clinical",
    readTime: "11 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## What Are Beta Blockers?

Beta blockers (beta-adrenergic blocking agents) work by competitively blocking catecholamines — epinephrine and norepinephrine — at beta-adrenergic receptor sites. The result: decreased heart rate, decreased myocardial contractility, and reduced blood pressure.

For nurses, beta blockers appear constantly — in cardiac care, ICU, medical-surgical, and outpatient settings. They are also among the most frequently tested drug classes on the NCLEX. A solid command of beta blocker nursing considerations is non-negotiable for safe practice and exam success.

>>> Look up any beta blocker's full drug profile — interactions, contraindications, mechanisms — in the [Bio-Sync Drug Cards library](/drugs). Filter by drug class and get a complete nursing reference in seconds.

---

## Mechanism of Action — Why It Matters for Nursing

Understanding the mechanism is what turns memorized facts into applicable clinical judgment.

Beta-1 receptors are located primarily in the heart. Blocking them produces:
- Decreased heart rate (negative chronotropy)
- Decreased force of contraction (negative inotropy)
- Decreased conduction velocity through the AV node (negative dromotropy)
- Reduced cardiac output → reduced blood pressure

Beta-2 receptors are located in the bronchioles, peripheral vasculature, and uterus. Non-selective beta blockers block both beta-1 and beta-2 receptors, which is why they can cause bronchoconstriction — a critical nursing safety consideration.

**The clinical bottom line**: beta blockers slow the heart, lower blood pressure, and reduce myocardial oxygen demand. That profile makes them useful for hypertension, angina, heart failure, and post-MI patients — and dangerous for patients with asthma, bradycardia, or cardiogenic shock.

---

## Cardioselective vs. Non-Selective Beta Blockers

This distinction appears directly on the NCLEX and drives patient safety decisions at the bedside.

| Drug | Selectivity | Common Dose | Route |
|---|---|---|---|
| Metoprolol (Lopressor, Toprol XL) | Beta-1 selective | 25–200 mg/day | PO; IV for acute MI |
| Atenolol (Tenormin) | Beta-1 selective | 25–100 mg/day | PO |
| Bisoprolol (Zebeta) | Beta-1 selective | 2.5–10 mg/day | PO |
| Carvedilol (Coreg) | Non-selective + alpha-1 | 3.125–25 mg BID | PO |
| Labetalol (Trandate) | Non-selective + alpha-1 | 100–400 mg BID | PO; IV for hypertensive urgency |
| Propranolol (Inderal) | Non-selective | 10–80 mg BID-QID | PO; IV |
| Nadolol (Corgard) | Non-selective | 40–240 mg/day | PO |

**Cardioselective agents** (metoprolol, atenolol, bisoprolol) preferentially block beta-1 receptors at normal doses, making them safer in patients with mild, well-controlled asthma or COPD. At high doses, selectivity is lost.

**Non-selective agents** (propranolol, nadolol) block both beta-1 and beta-2 receptors and are generally avoided in patients with reactive airway disease.

---

## Indications — Why Patients Are On This Drug

Before you give any beta blocker, know why it was prescribed. The indication shapes your assessment priorities.

- **Hypertension**: Beta blockers are often second-line; the goal is BP within target range
- **Angina (stable and unstable)**: Reduce myocardial oxygen demand by slowing HR and decreasing contractility
- **Post-MI (acute myocardial infarction)**: Shown to reduce mortality when started within 24 hours; reduces reinfarction risk
- **Heart failure with reduced EF (HFrEF)**: Carvedilol, metoprolol succinate, and bisoprolol are FDA-approved for HF; started at low doses and titrated up slowly
- **Atrial fibrillation / flutter**: Rate control by slowing AV conduction
- **Supraventricular tachycardia (SVT)**: IV metoprolol or atenolol to terminate
- **Migraine prophylaxis**: Propranolol is first-line
- **Essential tremor**: Propranolol
- **Hyperthyroidism / thyroid storm**: Propranolol controls adrenergic symptoms (tachycardia, tremor) while definitive treatment is arranged
- **Pheochromocytoma**: Beta blocker only given AFTER alpha blocker — never first, or hypertensive crisis can result

---

## Pre-Administration Assessment — The Critical Checks

This is where the NCLEX loves to test you, and where real-world errors happen.

**Check 1 — Heart Rate**
Take the apical pulse for one full minute before giving any beta blocker. Hold and notify the provider if:
- Adult: HR < 60 bpm
- Pediatric patients: HR below age-specific threshold (obtain facility parameters)

**Check 2 — Blood Pressure**
Hold and notify if systolic BP < 90 mmHg (or per provider parameters). Beta blockers lower BP — giving them to a hypotensive patient can cause cardiovascular collapse.

**Check 3 — Respiratory Status**
Auscultate lung sounds. Ask about asthma or COPD history. Non-selective beta blockers are contraindicated in active bronchospasm. Even cardioselective agents require caution.

**Check 4 — Current Glucose**
Beta blockers mask the tachycardia that warns patients of hypoglycemia. In diabetic patients, review the most recent blood glucose and ensure the patient is alert enough to recognize other hypoglycemia symptoms (diaphoresis is NOT masked and remains a reliable sign).

**Check 5 — Allergies and Contraindications**
Absolute contraindications:
- Cardiogenic shock
- Decompensated heart failure (acute)
- Severe bradycardia or second/third-degree AV block (without pacemaker)
- Sick sinus syndrome (without pacemaker)
- Active bronchospasm

---

## Administration — Route-Specific Nursing Points

**Oral administration:**
- Give with or without food consistently (food affects absorption variability across beta blockers)
- Sustained-release formulations (Toprol XL, Coreg CR): never crush or chew — swallow whole
- Metoprolol succinate (extended release) vs. metoprolol tartrate (immediate release): they are NOT interchangeable on a mg-for-mg basis

**IV administration (metoprolol, labetalol, esmolol):**
- IV metoprolol (Lopressor IV): give over 1–2 minutes; continuous cardiac monitoring required
- Labetalol IV infusion: continuous BP monitoring; patient must remain supine during IV administration (orthostatic hypotension risk)
- Esmolol (Brevibloc): ultra-short acting; given as IV infusion; titrated to effect; monitor BP and HR every 5–15 minutes during initiation

**Timing:**
- Give at the same time each day for consistent plasma levels
- If a dose is missed: take as soon as remembered, unless it is almost time for the next dose — never double up

---

## Side Effects and Adverse Reactions

| Side Effect | Mechanism | Nursing Response |
|---|---|---|
| Bradycardia | Beta-1 blockade, reduced SA node firing | Hold drug; notify provider; continuous monitoring |
| Hypotension | Reduced cardiac output, peripheral vasodilation | Hold; position supine; notify provider |
| Bronchoconstriction | Beta-2 blockade (non-selective agents) | Hold non-selective agent; bronchodilator; notify provider |
| Fatigue / lethargy | Reduced cardiac output | Educate patient; assess activity tolerance |
| Cold extremities | Peripheral vasoconstriction | Warm environment; assess for Raynaud's exacerbation |
| Masked hypoglycemia | Suppressed tachycardic response | Educate diabetic patients; monitor for diaphoresis |
| Depression / sleep disturbance | CNS penetration (especially propranolol) | Assess mood; consider alternative if severe |
| Sexual dysfunction | Unclear; possibly related to reduced cardiac output | Document; discuss with provider |
| Rebound hypertension | Upregulation of beta receptors with abrupt withdrawal | NEVER stop abruptly — always taper |

---

## The Most Important Teaching Point — Never Stop Abruptly

Abrupt discontinuation of beta blockers causes **rebound sympathetic stimulation** — a rapid and dangerous spike in heart rate and blood pressure that can trigger angina, MI, or hypertensive crisis.

**Patient teaching — word for word:**
"Do not stop taking this medication on your own, even if you feel fine. If you want to stop, talk to your provider first. Your dose will be gradually reduced over 1 to 2 weeks."

This is tested on the NCLEX repeatedly. It applies to all beta blockers.

>>> The [Bio-Sync Drug Cards library](/drugs) includes patient-ready teaching summaries for every major beta blocker — including metoprolol, carvedilol, labetalol, and propranolol. Use them to prep for patient education questions on the NCLEX.

---

## Complete Patient Teaching — All Points

Beyond the "never stop abruptly" rule, teach patients:

- **Take pulse before each dose**: If HR < 60 bpm, hold the dose and call the provider
- **Position changes**: Rise slowly from sitting or lying position — beta blockers can cause orthostatic hypotension, especially with labetalol and carvedilol
- **Avoid cold/allergy OTC medications**: Many contain sympathomimetics (pseudoephedrine, phenylephrine) that counteract the beta blocker
- **Alcohol**: Potentiates hypotension — use with caution
- **Diabetic patients**: Know your other hypoglycemia signs. Sweating still occurs even when your heart rate is blocked.
- **Exercise tolerance**: May be reduced. Heart rate will not increase as expected during activity — do not use HR as an exercise guide; use perceived exertion scale instead
- **Missed dose**: Take it as soon as remembered unless near the next dose time — never double up
- **Medical alert bracelet**: Recommended for patients on chronic beta blocker therapy so emergency providers know

---

## Drug Interactions — Know These for NCLEX

| Interacting Drug | Effect | Nursing Action |
|---|---|---|
| Calcium channel blockers (diltiazem, verapamil) | Additive bradycardia and AV block | Monitor HR and ECG; avoid combination if possible |
| Digoxin | Additive bradycardia | Monitor HR; watch for digoxin toxicity with hypokalemia |
| NSAIDs (ibuprofen, naproxen) | Reduce antihypertensive effect | Monitor BP; educate patient to avoid regular NSAID use |
| Antidiabetic agents | Enhanced hypoglycemia; masked tachycardia | Monitor glucose; educate patient |
| Clonidine | Do not use together; if discontinuing clonidine, taper clonidine AFTER discontinuing beta blocker | Risk of severe rebound hypertension |
| Antiarrhythmics (amiodarone) | Additive bradycardia; AV block | Monitor HR and rhythm continuously |
| Epinephrine | Severe hypertension (alpha-1 unopposed with non-selective beta blocker) | Inform anesthesia and emergency teams of beta blocker use |

---

## Special Populations

**Elderly patients:**
- Start at lowest effective dose ("start low, go slow")
- Higher risk of falls from hypotension and bradycardia
- CNS side effects (confusion, depression) more common — especially with lipophilic agents like propranolol

**Pregnancy:**
- Beta blockers are generally considered relatively safe in pregnancy (used for chronic hypertension, thyrotoxicosis)
- Can cause fetal bradycardia, hypoglycemia, and intrauterine growth restriction
- Atenolol is typically avoided due to stronger association with growth restriction

**Renal impairment:**
- Water-soluble beta blockers (atenolol, nadolol) are renally excreted — require dose adjustment in CKD
- Lipophilic agents (metoprolol, propranolol) are hepatically metabolized — generally safer in renal impairment

**Patients with diabetes:**
- Use cardioselective agents preferentially
- Counsel on altered hypoglycemia warning signs
- Monitor glucose more frequently during initiation

---

## Beta Blocker Toxicity and Overdose

Beta blocker overdose is life-threatening and requires rapid recognition.

**Signs of toxicity:**
- Severe bradycardia (HR < 40 bpm)
- Hypotension
- Heart block (prolonged PR interval, second/third degree AV block on ECG)
- Bronchospasm
- Altered mental status
- Hypoglycemia (especially in diabetic or pediatric patients)

**Medical management:**
- Atropine: first-line for symptomatic bradycardia
- Glucagon: the classic antidote — counteracts beta blockade by increasing cAMP independently of beta receptors
- High-dose insulin (hyperinsulinemia-euglycemia therapy): used in severe cases
- IV lipid emulsion therapy: for lipophilic agents
- Cardiac pacing: for refractory bradycardia/heart block

**Nursing priorities**: Continuous cardiac monitoring, IV access, airway management, glucose monitoring, prepare for temporary pacing.

---

## NCLEX-Style Application

Beta blocker questions on the NCLEX test nursing judgment, not drug trivia. Here are the most common question patterns:

**Question pattern 1 — Hold or give?**
"A client with HTN and COPD has metoprolol 50 mg PO ordered. HR is 68, RR is 20, BP is 138/84. Lung sounds are clear. What does the nurse do?"
Answer: Give it. HR is above 60, BP is not hypotensive, lung sounds are clear, and metoprolol is cardioselective.

**Question pattern 2 — Priority teaching**
"A client is being discharged on carvedilol for heart failure. Which statement by the client indicates a need for further teaching?"
A) "I will take my pulse before each dose" → Correct understanding
B) "I can stop the medication if I feel dizzy" → Needs further teaching — never stop abruptly
Answer: B

**Question pattern 3 — Drug interaction**
"A client taking propranolol for migraine prevention reports using ibuprofen daily for back pain. What is the priority nursing action?"
Answer: Inform the provider — NSAIDs reduce the antihypertensive effect of beta blockers. Monitor BP and educate the patient.

**Question pattern 4 — Adverse effect identification**
"A diabetic client on atenolol becomes diaphoretic and confused. Blood glucose is 48 mg/dL. Why didn't the client feel their usual warning signs?"
Answer: Atenolol masked tachycardia (a classic hypoglycemia symptom). Diaphoresis was preserved because it is mediated by the sympathetic cholinergic system, not beta receptors.

>>> Ready to practice beta blocker questions in NCLEX format? The [Bio-Sync question bank](/nclex) includes pharmacology questions filtered by drug class. Run a focused pharmacology session and put this guide to work.

---

## Quick Reference Summary

**Before giving a beta blocker — always check:**
1. Apical HR for 1 full minute — hold if < 60 bpm
2. BP — hold if systolic < 90 mmHg
3. Respiratory status — contraindicated in active bronchospasm
4. Blood glucose in diabetic patients
5. Confirm cardioselective vs. non-selective for patients with reactive airway disease

**Always teach — never stop abruptly. Taper over 1–2 weeks.**

**Know the antidote for overdose — glucagon**, not naloxone, not flumazenil, not calcium gluconate. Glucagon.

The beta blocker is one of the safest and most effective drug classes in medicine when used correctly. As a nurse, your pre-administration assessment and patient teaching are what make it safe.
    `,
  },
  "nclex-pharmacology-tips": {
    id: "nclex-pharmacology-tips",
    title: "Top 20 NCLEX Pharmacology Tips Every Nursing Student Needs",
    excerpt:
      "Pharmacology is the #1 source of missed NCLEX questions. These 20 targeted tips cover drug classes, nursing priorities, and test-taking strategies to help you pass the first time.",
    category: "NCLEX Prep",
    readTime: "12 min read",
    date: "Jul 10, 2026",
    dateISO: "2026-07-10",
    content: `
## Why Pharmacology Dominates the NCLEX

Pharmacology questions make up 12–18% of every NCLEX-RN exam — and that percentage is climbing with the NGN format. More importantly, pharmacology knowledge is embedded in clinical judgment questions across every content category. A patient with heart failure question is also a pharmacology question. A postpartum complication question is also a pharmacology question.

The good news: you don't need to memorize every drug in the formulary. You need to master a framework. These 20 tips give you that framework.

>>> Already studying? [Start the free NCLEX question bank](/nclex) — no account required — or open [MAIA](/maia) and ask it to quiz you on any drug class right now.

---

## Tip 1: Learn Drug Classes, Not Individual Drugs

The NCLEX rarely asks about obscure drugs by name. It tests whether you understand drug classes — and applies your class-level knowledge to unfamiliar names within that class.

When you see "-olol," think beta-blocker. When you see "-pril," think ACE inhibitor. When you see "-statin," think cholesterol. Learn the suffix, apply the class rules, answer the question.

**Suffix cheat sheet:**

| Suffix | Drug Class | Key Nursing Point |
|---|---|---|
| -olol | Beta-blocker | Hold if HR <60 bpm |
| -pril | ACE inhibitor | Monitor for dry cough, hyperkalemia |
| -sartan | ARB | Pregnancy category X |
| -statin | HMG-CoA reductase inhibitor | Monitor LFTs, muscle pain |
| -azole | Antifungal | Monitor liver function |
| -mycin / -cillin | Antibiotic | Assess allergies first |
| -pam / -lam | Benzodiazepine | Fall risk, do not stop abruptly |
| -dipine | Calcium channel blocker | Monitor BP, edema |
| -tide / -tropin | Hormone/peptide | Route-specific considerations |

---

## Tip 2: Master the Five High-Alert Medication Categories

The Joint Commission identifies high-alert medications as drugs that carry a heightened risk of significant harm when used in error. NCLEX tests all five heavily.

- **Anticoagulants** (heparin, warfarin, enoxaparin): Monitor PTT for heparin, INR for warfarin, watch for bleeding signs
- **Insulin**: Always verify with a second nurse, know onset/peak/duration of each type
- **Opioids**: Respiratory rate before every dose; antidote is naloxone
- **Concentrated electrolytes**: Never give undiluted potassium IV; verify concentration
- **Chemotherapy**: PPE required, verify dosing independently, monitor CBC

---

## Tip 3: Know the "Hold" Rules Cold

Before giving any drug, the NCLEX expects you to check a parameter. Missing the hold rule is an automatic wrong answer.

| Drug / Class | Hold if... |
|---|---|
| Beta-blockers (metoprolol, atenolol) | HR <60 bpm |
| Digoxin | HR <60 bpm (adults), apical pulse 1 full minute |
| Antihypertensives | Systolic BP <90 mmHg (know your unit parameters) |
| Insulin | Patient is NPO / blood glucose situation warrants hold |
| Lithium | Toxicity signs present (tremor, ataxia, confusion) |
| Warfarin | INR supratherapeutic (>3 for most indications) |

---

## Tip 4: Antidotes Are Always Tested

Every major high-alert drug has a reversal agent. Know all of these:

| Drug / Overdose | Antidote |
|---|---|
| Opioids (morphine, oxycodone) | Naloxone (Narcan) |
| Benzodiazepines (lorazepam, diazepam) | Flumazenil |
| Warfarin (Coumadin) | Vitamin K (phytonadione) |
| Heparin | Protamine sulfate |
| Acetaminophen | N-acetylcysteine (Mucomyst) |
| Magnesium sulfate toxicity | Calcium gluconate |
| Digoxin toxicity | Digibind (digoxin immune Fab) |
| Iron overdose | Deferoxamine |
| Methotrexate | Leucovorin (folinic acid) |

---

## Tip 5: Understand Anticoagulant Monitoring — Lab Values Matter

Anticoagulants appear on almost every NCLEX exam. Know which lab to monitor for which drug:

- **Heparin (unfractionated)**: PTT (therapeutic: 60–100 seconds, or 1.5–2.5× normal)
- **Warfarin (Coumadin)**: INR (therapeutic: 2.0–3.0 for most indications; 2.5–3.5 for mechanical heart valves)
- **Enoxaparin (Lovenox)**: No routine monitoring in most patients; anti-Xa level if needed
- **Dabigatran, rivaroxaban, apixaban (DOACs)**: No routine monitoring; creatinine clearance before initiating

**NCLEX trap**: "The patient's INR is 1.5 and they're on warfarin for DVT — what do you do?" INR 1.5 is subtherapeutic. The answer involves notifying the provider, not continuing the current dose.

---

## Tip 6: Cardiac Drugs — Know the Mechanism, Not Just the Effect

The NCLEX loves cardiac pharmacology because it connects mechanism to patient assessment. The safest approach: know why a drug does what it does.

- **Digoxin**: Inhibits Na/K ATPase → increased intracellular calcium → stronger heart contractions (positive inotrope) + slower SA/AV node conduction (negative chronotrope)
- **Furosemide (Lasix)**: Loop diuretic, blocks Na/K/Cl reabsorption in loop of Henle → massive diuresis, potassium loss
- **Spironolactone**: Aldosterone antagonist → potassium-sparing diuresis; monitor for hyperkalemia
- **Nitroglycerin**: Venodilator → decreases preload → reduces cardiac workload; give SL first, then IV drip for acute angina

---

## Tip 7: Insulin — Peak Times Cause Hypoglycemia

Insulin hypoglycemia occurs at peak time. This is the highest-stakes pharmacology fact on the NCLEX.

| Insulin Type | Examples | Onset | Peak | Duration |
|---|---|---|---|---|
| Rapid-acting | Lispro (Humalog), Aspart (NovoLog) | 15 min | 30–90 min | 3–5 hr |
| Short-acting | Regular (Humulin R) | 30–60 min | 2–3 hr | 5–8 hr |
| Intermediate | NPH (Humulin N) | 1–2 hr | 4–12 hr | 12–18 hr |
| Long-acting | Glargine (Lantus), Detemir | 1–2 hr | No peak | 20–24 hr |

**NCLEX question pattern**: "An NPH insulin was given at 0800. At what time is the patient most at risk for hypoglycemia?" Peak of NPH is 4–12 hours after injection — highest risk between 1200–2000.

>>> Not sure you have insulin timing locked in? Open [MAIA](/maia) and type: "Quiz me on insulin onset, peak, and duration using NCLEX-style scenarios." It will drill you until it sticks.

---

## Tip 8: Psychiatric Medications — Side Effects Are the Question

Mental health pharmacology NCLEX questions almost always focus on side effects and patient teaching, not mechanisms.

- **Lithium**: Narrow therapeutic window (0.6–1.2 mEq/L). Toxicity: coarse tremor, ataxia, confusion, seizures. Requires adequate sodium and fluid intake. Monitor renal function.
- **Antipsychotics (haloperidol, risperidone, olanzapine)**: Watch for extrapyramidal symptoms (EPS) — tardive dyskinesia, akathisia, dystonia. Neuroleptic malignant syndrome (NMS) is life-threatening: hyperthermia, rigidity, altered consciousness, autonomic instability.
- **SSRIs (fluoxetine, sertraline)**: Serotonin syndrome risk — hyperthermia, clonus, diaphoresis, agitation. Can occur when combined with MAOIs, triptans, tramadol.
- **MAOIs (phenelzine, tranylcypromine)**: Tyramine restriction (aged cheese, cured meats, red wine). Hypertensive crisis risk. 14-day washout before switching to SSRI.
- **Benzodiazepines**: Never stop abruptly — risk of withdrawal seizures. Taper required.

---

## Tip 9: Antibiotics — Know What Matters Before Giving

The NCLEX expects nurses to do three things before giving any antibiotic:

1. **Assess allergies** — Ask specifically about past reactions, not just "any allergies?"
2. **Get cultures before the first dose** — Blood cultures, wound cultures, urine cultures must be obtained before antibiotics are started or results are compromised
3. **Verify the "rights"** — Right patient, drug, dose, route, time — and the right indication

**Class-specific nursing points:**
- **Aminoglycosides** (gentamicin, tobramycin): Nephrotoxic and ototoxic. Monitor BUN/creatinine and hearing. Trough levels before dose.
- **Vancomycin**: Monitor troughs, assess for red man syndrome (histamine reaction — slow infusion, give diphenhydramine). Monitor renal function.
- **Fluoroquinolones** (-floxacin): Tendon rupture risk. Avoid in children and pregnant patients.
- **Tetracyclines**: Avoid with dairy, antacids, iron (chelation). Photosensitivity. Contraindicated in pregnancy and children <8 years.
- **Metronidazole (Flagyl)**: Avoid alcohol (disulfiram-like reaction).

---

## Tip 10: Corticosteroids — One Drug, Many Systems

Steroids (prednisone, methylprednisolone, dexamethasone) appear across every nursing specialty on the NCLEX. Know this universal profile:

- **Immune effects**: Suppress inflammation and immune response → infection risk
- **Metabolic effects**: Hyperglycemia (even in non-diabetic patients), sodium retention, potassium and calcium loss
- **GI effects**: Ulcer risk — give with food
- **Long-term effects**: Osteoporosis, Cushing's syndrome, adrenal suppression
- **Never stop abruptly**: Adrenal crisis risk — taper always required

**NCLEX priority**: A patient on long-term prednisone reports a blood glucose of 280 mg/dL. Notify the provider — steroid-induced hyperglycemia requires insulin adjustment.

>>> You've covered 10 tips — put them to work now. [Filter the NCLEX bank by Pharmacology](/nclex) and run a 20-question block before continuing.

---

## Tip 11: Pain Management — The Opioid Framework

- **Assess before and after**: Pain scale, respiratory rate, level of sedation
- **Respiratory depression**: RR <12 is the critical threshold — hold opioid, notify provider, prepare naloxone
- **Equianalgesic dosing**: IV morphine 10 mg ≈ oral morphine 30 mg ≈ IV hydromorphone 1.5 mg
- **PCA pumps**: Only the patient presses the button — never a nurse or family member
- **Non-opioid ladder**: Try NSAIDs and acetaminophen first; opioids for moderate-severe pain unresponsive to non-opioids

---

## Tip 12: Diuretics — Three Classes, Three Clinical Pictures

| Diuretic Type | Example | Potassium Effect | Primary Use |
|---|---|---|---|
| Loop | Furosemide (Lasix) | Loses K+ | CHF, pulmonary edema, acute kidney injury |
| Thiazide | Hydrochlorothiazide (HCTZ) | Loses K+ | Hypertension, mild edema |
| Potassium-sparing | Spironolactone | Retains K+ | CHF (with loop), hyperaldosteronism |

**NCLEX trap**: A patient on furosemide and digoxin develops hypokalemia. Why is this dangerous? Hypokalemia potentiates digoxin toxicity. Monitor for both — and replace potassium before it becomes a crisis.

---

## Tip 13: Respiratory Medications — Inhalers in Order

**Bronchodilators before corticosteroids** — always. This is a classic NCLEX priority question.

1. **Short-acting beta-agonist (SABA)** — albuterol (Ventolin): Rescue inhaler, opens the airway first
2. **Corticosteroid inhaler** — fluticasone (Flovent): Given after bronchodilator so it penetrates deeper

**Other respiratory drugs:**
- **Ipratropium (Atrovent)**: Anticholinergic bronchodilator — watch for urinary retention, dry mouth, blurred vision
- **Montelukast (Singulair)**: Leukotriene receptor antagonist — not a rescue drug, for maintenance only
- **Theophylline**: Narrow therapeutic window (10–20 mcg/mL). Toxicity: tachycardia, nausea, seizures

---

## Tip 14: Neurological Medications — Seizures and Parkinson's

- **Phenytoin (Dilantin)**: Therapeutic range 10–20 mcg/mL. Gingival hyperplasia, teratogenic. IV administration — do not mix with dextrose solutions. Monitor for IV extravasation.
- **Valproic acid**: Hepatotoxic, teratogenic (neural tube defects). Monitor LFTs.
- **Levodopa/carbidopa (Sinemet)**: For Parkinson's. Take on empty stomach for best absorption. Urine may turn red-orange (harmless).
- **Benztropine (Cogentin)**: Anticholinergic used to treat EPS from antipsychotics

---

## Tip 15: Thyroid and Endocrine Medications

- **Levothyroxine (Synthroid)**: Take in the morning on an empty stomach, 30–60 min before food. Avoid calcium, iron, antacids within 4 hours.
- **Methimazole / PTU**: Treat hyperthyroidism. Monitor for agranulocytosis (sore throat, fever → hold and report).
- **Metformin**: Hold 48 hours before contrast dye procedures (lactic acidosis risk). Not to be used with renal failure.
- **Glipizide / glyburide (sulfonylureas)**: Hypoglycemia risk even without insulin; give with meals.

---

## Tip 16: Women's Health Pharmacology — OB Drugs Are High-Stakes

- **Magnesium sulfate**: Used for eclampsia prevention and preterm labor tocolysis. Toxicity: absent DTRs, RR <12, urine output <25–30 mL/hr, serum Mg >9 mEq/L. **Antidote: calcium gluconate at bedside always.**
- **Oxytocin (Pitocin)**: Stimulates contractions. Monitor for uterine hyperstimulation (>5 contractions in 10 min) and fetal heart decelerations. Discontinue infusion if hyperstimulation occurs.
- **Terbutaline**: Beta-2 agonist tocolytic. Watch for maternal tachycardia, hypokalemia, hyperglycemia.
- **RhoGAM (Rh immunoglobulin)**: Give to Rh-negative mothers within 72 hours of delivery of Rh-positive infant or after any bleeding event.

---

## Tip 17: Pediatric Pharmacology — Weight-Based Dosing and Safety

The NCLEX tests whether you can safely calculate and verify pediatric dosing. Key principles:

- **Weight-based dosing**: Most pediatric drugs are dosed in mg/kg. Verify the ordered dose falls within the safe range before giving.
- **Acetaminophen**: 10–15 mg/kg every 4–6 hours. Maximum 75 mg/kg/day (or 5 doses per day).
- **Ibuprofen**: Not for children under 6 months. Give with food.
- **Digoxin in pediatrics**: Apical pulse for 1 full minute. Hold if HR <90 bpm in infants, <70 bpm in older children.
- **Aspirin contraindication**: Never give to children with viral illness — Reye's syndrome risk.

---

## Tip 18: Chemotherapy — Safe Handling and Monitoring Priorities

Chemotherapy questions test safety and monitoring, not mechanisms of action.

- **Bone marrow suppression**: Monitor CBC. Nadir (lowest point) occurs 7–14 days after treatment. Neutropenia = infection risk. Thrombocytopenia = bleeding risk. Anemia = fatigue and dyspnea.
- **Neutropenic precautions**: Private room, avoid raw foods and fresh flowers, no rectal temperatures, mask on visitors with respiratory symptoms.
- **Extravasation**: Vesicant chemo (doxorubicin, vincristine) causes tissue necrosis if IV extravasates. Stop infusion immediately, leave catheter in place, follow protocol.
- **Safe handling**: PPE (gloves, gown, face shield) for preparation, administration, and disposal. Closed-system drug transfer devices.

---

## Tip 19: The Test-Taking Strategy for Pharmacology Questions

When you don't know a drug, use this decision tree:

1. **Identify the class** from the drug name suffix (see Tip 1)
2. **Apply ABC priority** — does this drug affect airway, breathing, or circulation?
3. **Ask: is this patient assessment or intervention?** NCLEX almost always wants assessment before intervention
4. **Eliminate wrong answers**: Cross out anything that ignores safety, skips assessment, or delegates inappropriately
5. **When two answers both seem right**: Choose the more conservative option — assess before acting, and get help before acting alone

**The "never" list**: Never crush extended-release medications, never give undiluted IV potassium, never give a drug without knowing its indication, never skip the allergy check.

---

## Tip 20: Practice Is the Only Way to Lock This In

Reading pharmacology content is necessary but not sufficient. The NCLEX tests application in clinical scenarios — not recall of facts. The nursing students who pass pharmacology questions are the ones who have practiced pharmacology questions.

For every drug class above, do 20 practice questions before moving on. The [Bio-Sync NCLEX question bank](/nclex) lets you filter by Pharmacology so every session is targeted. After every missed question, identify whether you missed the drug knowledge, the nursing priority, or the clinical judgment. Those three failure modes require three different remediation strategies.

Use [MAIA](/maia) to go deep on concepts you keep missing. Ask: "Why would I hold this drug and what assessment findings confirm that decision?" That clinical reasoning chain — drug mechanism to patient assessment to nursing action — is exactly what the NCLEX rewards.

---

## Your NCLEX Pharmacology Study Plan

**Week 1 — Foundations**: Cardiac (digoxin, antihypertensives, anticoagulants, diuretics). Do 30 pharmacology questions per day.

**Week 2 — High-Alert Drugs**: Insulin, opioids, chemotherapy, concentrated electrolytes, OB medications. Do 40 questions per day.

**Week 3 — Specialty Drugs**: Psychiatric, antibiotics, respiratory, neurological, endocrine. Do 50 questions per day.

**Week 4 — Mixed Pharmacology Review**: Full-length pharmacology question blocks. Review every incorrect answer with MAIA. Simulate test conditions.

The goal is not to memorize 500 drugs. The goal is to build a clinical reasoning framework that works on any drug the NCLEX puts in front of you.

>>> Need more MAIA messages or document slots as your prep intensifies? Compare [free vs. paid plan features](/pricing) — Pro unlocks 20 MAIA sessions per day and unlimited pharmacology question practice.
    `,
  },
  "nclex-high-yield-2026": {
    id: "nclex-high-yield-2026",
    title: "10 High-Yield NCLEX Topics Every Nursing Student Must Know in 2026",
    excerpt: "From priority delegation to pharmacology, these ten topics appear on nearly every NCLEX exam.",
    category: "NCLEX Prep",
    readTime: "6 min read",
    date: "Jun 18, 2026",
    dateISO: "2026-06-18",
    content: `
## Why These 10 Topics?

The NCLEX-RN Next Generation (NGN) exam emphasizes clinical judgment more than ever before. But the underlying content areas haven't changed — pharmacology, prioritization, and safety remain the highest-yield domains for most students.

We analyzed failure patterns across thousands of NCLEX attempts. The following 10 topics account for a disproportionate share of missed questions. Master these, and your pass rate climbs.

---

## 1. Pharmacology — Drug Classes, Not Individual Drugs

Don't memorize every drug. Memorize *classes*.

- **Beta-blockers**: Mechanism (block adrenergic receptors), key uses (HTN, angina, post-MI, HF), nursing checks (hold if HR <60), patient teaching (never stop abruptly)
- **ACE inhibitors**: "-pril" suffix, dry cough side effect, hyperkalemia risk, contraindicated in pregnancy
- **Diuretics**: Thiazides for HTN, loop (furosemide) for edema/HF, potassium-sparing (spironolactone) for hypokalemia risk prevention

**NCLEX approach**: When you see a drug question you don't recognize, identify the class from the suffix. Then apply class-level nursing considerations.

---

## 2. Prioritization — The NCLEX's #1 Category

The NGN NCLEX loves prioritization questions because they test clinical judgment, not rote memorization.

**The framework (in order):**
1. **A-B-Cs** — Airway, Breathing, Circulation always first
2. **Maslow's Hierarchy** — Physiological > Safety > Love > Esteem > Actualization
3. **Actual > Potential** — Address what's happening now before what might happen

**Delegation rules:**
- RN delegates to LPN/UAP but retains accountability
- LPN: stable, predictable patients; routine medications; wound care (not assessment)
- UAP: bathing, feeding, ambulation, vital signs on *stable* patients; never assessment, teaching, or critical decisions

---

## 3. Fluid & Electrolytes

Fluid and electrolyte questions are everywhere because imbalances affect every body system.

**Must-knows:**
| Imbalance | Key Sign | Nursing Priority |
|---|---|---|
| Hyponatremia | Confusion, seizures | Fluid restriction, monitor neuro |
| Hyperkalemia | Peaked T waves, dysrhythmia | Cardiac monitoring, kayexalate |
| Hypocalcemia | Chvostek's/Trousseau's signs | IV calcium gluconate, seizure precautions |
| Hypokalemia | Muscle weakness, U waves on ECG | Oral or IV K+ replacement |

---

## 4. Safety — Always-Correct Answers

Certain NCLEX answer choices are almost always correct when safety is at stake:
- **Assess first** before intervening (unless immediate danger)
- **Call for help** in emergency before abandoning assessment
- **Informed consent** before any procedure
- **Restraints** = last resort after all alternatives exhausted

---

## 5. Infection Control — Transmission-Based Precautions

| Precaution | Conditions | PPE |
|---|---|---|
| Airborne | TB, measles, varicella | N95 + negative pressure room |
| Droplet | Flu, pertussis, meningitis | Surgical mask |
| Contact | MRSA, C. diff, VRE | Gloves + gown |

**Key NCLEX fact**: C. diff requires *soap and water* — alcohol hand gels do NOT kill spores.

---

## 6. Mental Health — Therapeutic Communication

NCLEX tests whether you know when NOT to speak. Key therapeutic techniques:
- **Open-ended questions**: "Tell me more about that"
- **Reflection**: Repeat back key content
- **Silence**: Often the right answer on NCLEX mental health questions
- **Avoid**: Giving advice, false reassurance ("everything will be fine"), closed questions, defending the healthcare team

---

## 7. Maternal-Child — High-Alert Drugs

OB pharmacology is heavily tested. Know these cold:

- **Magnesium sulfate**: Used for eclampsia/preterm labor. Toxicity: absent DTRs, RR <12, UO <30mL/hr. Antidote: calcium gluconate
- **Oxytocin (Pitocin)**: Monitor uterine contractions (<5 in 10 min), FHR, BP
- **Terbutaline**: Stops preterm contractions. Monitor maternal HR (tachycardia)

---

## 8. Pediatrics — Growth and Development

NCLEX frequently pairs clinical scenarios with developmental milestones. Know these:
- **Infant (1yr)**: Pincer grasp, says 1-2 words, walks with support
- **Toddler (2-3yr)**: Parallel play, ~50 words at 2, scribbles
- **Preschool (3-5yr)**: Cooperative play, 2,000+ words, fears mutilation
- **School age (6-12yr)**: Industry vs inferiority, peer relationships, logical thinking
- **Adolescent**: Identity formation, risk-taking, body image concerns

---

## 9. Leadership & Management — Delegation and Prioritization in Practice

NCLEX leadership questions are "which patient do you see first?" and "what do you delegate?"

**See first**: The most physiologically unstable, airway-compromised, or acutely deteriorating patient.

**Common trap**: New post-op patients are NOT always the most critical. A 2-day post-op with a fever may be more stable than a patient with a sat of 87%.

---

## 10. Chronic Disease Management — Self-Management Teaching

Patient education questions are everywhere. Focus on:
- **COPD**: Pursed-lip breathing, tripod position, low-flow O2 (usually 2-3L)
- **CHF**: Daily weights (report >2lb/day gain), fluid restriction, sodium restriction
- **Diabetes**: Signs of hypo/hyperglycemia, foot care, sick day rules, insulin storage
- **Hypertension**: DASH diet, medication adherence, home BP monitoring technique

---

## Study Strategy

**Don't read — practice.** NCLEX rewards application, not memorization. For every topic above, practice 20 questions before moving on. Use the Bio-Sync NCLEX bank to drill each category.

**Use MAIA for deep dives.** After a question you missed, ask MAIA: *"Explain why [wrong answer] is wrong and [right answer] is right for this concept."* That single conversation cements the reasoning faster than re-reading a textbook chapter.
    `,
  },
  "maia-pharmacology-faster": {
    id: "maia-pharmacology-faster",
    title: "How MAIA Helps You Learn Pharmacology 3x Faster",
    excerpt: "We analyzed 50,000 MAIA conversations to identify the most effective study strategies.",
    category: "Platform",
    readTime: "4 min read",
    date: "Jun 14, 2026",
    dateISO: "2026-06-14",
    content: `
## The Data Behind the Claim

We analyzed conversation patterns across 50,000+ MAIA study sessions. Students who used the following strategies showed measurably better retention on follow-up NCLEX question attempts.

---

## Strategy 1: Ask Why, Not What

Most students ask: *"What are the side effects of metoprolol?"*

High performers ask: *"Why does metoprolol cause bradycardia, and why would I hold it before giving it?"*

The second question forces MAIA to explain the mechanism, which is exactly what the NCLEX tests. MAIA connects: beta-1 receptor blockade → decreased SA node firing → decreased heart rate → hold if <60 bpm.

That chain of reasoning sticks. A side effect list doesn't.

---

## Strategy 2: Quiz Mode After Teaching

After any teaching exchange, type: *"Now quiz me on this."*

MAIA immediately flips into question mode — presenting NCLEX-style scenarios using the exact concept you just learned. This forced retrieval is the single most evidence-based study technique for retention.

---

## Strategy 3: The Mistake Follow-Up

When you get an NCLEX question wrong, paste it into MAIA with: *"I chose [A] but the answer was [C]. Walk me through the clinical reasoning."*

MAIA explains not just why C is right, but why A *seems* right and what the NCLEX is actually testing. Students who do this after every missed question converge on clinical judgment faster than any other method.

---

## Why It Works: Active Recall + Immediate Feedback

Traditional studying is passive. Reading a chapter, reviewing notes, watching a lecture — all passive. Retention fades within 48 hours.

MAIA conversations are active. Every response you type is an attempt at recall. MAIA's correction is immediate feedback. This is the learning loop that produces lasting retention.

The "3x faster" figure comes from students reaching equivalent NCLEX readiness scores in 3 weeks of daily MAIA use vs. 9 weeks of traditional study. Your results will vary — but the strategy is the same.
    `,
  },
};

const CATEGORY_COLORS: Record<string, string> = {
  "NCLEX Prep": "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
  "Platform": "bg-blue-500/20 text-blue-400 border-blue-500/30",
  "Clinical": "bg-green-500/20 text-green-400 border-green-500/30",
  "Student Stories": "bg-purple-500/20 text-purple-400 border-purple-500/30",
};

function parseInline(text: string): React.ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  if (parts.length === 1) return text;
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (m) {
          return (
            <Link key={i} to={m[2]} className="text-[#D1A84B] hover:underline font-medium">
              {m[1]}
            </Link>
          );
        }
        return part || null;
      })}
    </>
  );
}

function renderContent(content: string) {
  const lines = content.trim().split("\n");
  const elements: React.ReactNode[] = [];
  let key = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("## ")) {
      elements.push(<h2 key={key++} className="text-xl font-bold text-white mt-8 mb-3">{line.slice(3)}</h2>);
    } else if (line.startsWith(">>> ")) {
      elements.push(
        <div key={key++} className="my-5 bg-[#D1A84B]/10 border border-[#D1A84B]/25 rounded-xl px-5 py-4 text-sm text-[#8A9BB0] leading-relaxed">
          {parseInline(line.slice(4))}
        </div>
      );
    } else if (line.startsWith("**") && line.endsWith("**")) {
      elements.push(<p key={key++} className="font-bold text-white my-2">{parseInline(line.slice(2, -2))}</p>);
    } else if (line.startsWith("- ")) {
      elements.push(<li key={key++} className="text-[#8A9BB0] ml-4 mb-1 list-disc">{parseInline(line.slice(2))}</li>);
    } else if (line.match(/^\d+\. /)) {
      elements.push(<li key={key++} className="text-[#8A9BB0] ml-4 mb-1 list-decimal">{parseInline(line.replace(/^\d+\. /, ""))}</li>);
    } else if (line.startsWith("| ")) {
      elements.push(<p key={key++} className="text-[#8A9BB0] text-sm font-mono my-0.5">{line}</p>);
    } else if (line === "---") {
      elements.push(<hr key={key++} className="border-[#1B2331] my-6" />);
    } else if (line.trim()) {
      elements.push(<p key={key++} className="text-[#8A9BB0] leading-relaxed mb-3">{parseInline(line)}</p>);
    }
  }

  return elements;
}

function BlogPostJsonLd({ post, url }: { post: (typeof POSTS)[string]; url: string }) {
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post.title,
    "description": post.excerpt,
    "datePublished": post.dateISO,
    "author": {
      "@type": "Organization",
      "name": SITE_NAME,
      "url": SITE_URL,
    },
    "publisher": {
      "@type": "Organization",
      "name": SITE_NAME,
      "url": SITE_URL,
    },
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": url,
    },
    "articleSection": post.category,
    "keywords": ["nursing", "NCLEX", post.category],
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": `${SITE_URL}/`,
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Blog",
        "item": `${SITE_URL}/blog`,
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": post.title,
        "item": url,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
    </>
  );
}

export default function BlogPostPage() {
  const { id } = useParams<{ id: string }>();
  const fullPost = id ? POSTS[id] : null;
  const meta = id ? (BLOG_POSTS_BY_ID[id] ?? null) : null;

  // Post not found in either manifest — hard 404 state
  if (!meta) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center w-full">
        <BookOpen className="w-12 h-12 text-[#8A9BB0] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-4">Post Not Found</h1>
        <p className="text-[#8A9BB0] mb-8">This article doesn't exist or has been removed.</p>
        <Link to="/blog" className="text-[#D1A84B] hover:underline">← Back to Blog</Link>
      </div>
    );
  }

  // Post metadata exists but full content not yet written — show a stub
  if (!fullPost) {
    const catCls = CATEGORY_COLORS[meta.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]";
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        <PageMeta
          title={`${meta.title} — Bio-Sync Academy`}
          description={meta.excerpt}
          path={`/blog/${meta.id}`}
        />
        <Link to="/blog" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm mb-8">
          <ArrowLeft className="w-4 h-4" /> Back to Blog
        </Link>
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${catCls}`}>
            <Tag className="w-3 h-3" /> {meta.category}
          </span>
          <span className="flex items-center gap-1.5 text-sm text-[#8A9BB0]">
            <Clock className="w-4 h-4" /> {meta.readTime}
          </span>
          <span className="text-sm text-[#8A9BB0]">{meta.date}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight mb-6">{meta.title}</h1>
        <p className="text-lg text-[#8A9BB0] leading-relaxed mb-10 pb-8 border-b border-[#1B2331]">{meta.excerpt}</p>
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 text-center">
          <BookOpen className="w-10 h-10 text-[#D1A84B] mx-auto mb-4" />
          <p className="text-white font-semibold mb-2">Full article coming soon</p>
          <p className="text-[#8A9BB0] text-sm mb-6">This piece is being prepared by our nursing education team.</p>
          <Link to="/blog" className="text-[#D1A84B] hover:underline text-sm">← See all articles</Link>
        </div>
      </div>
    );
  }

  const post = fullPost;
  const catCls = CATEGORY_COLORS[post.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]";
  const canonicalUrl = `${SITE_URL}/blog/${post.id}`;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <BlogPostJsonLd post={post} url={canonicalUrl} />
      <PageMeta
        title={`${post.title} — Bio-Sync Academy`}
        description={post.excerpt}
        path={`/blog/${post.id}`}
      />

      {/* Breadcrumb nav */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#8A9BB0] mb-6">
        <Link to="/" className="hover:text-white transition-colors">Home</Link>
        <ChevronRight className="w-3 h-3 flex-shrink-0" />
        <Link to="/blog" className="hover:text-white transition-colors">Blog</Link>
        <ChevronRight className="w-3 h-3 flex-shrink-0" />
        <span className="text-[#8A9BB0] truncate max-w-[200px] sm:max-w-xs">{post.title}</span>
      </nav>

      {/* Back link */}
      <Link to="/blog" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm mb-8">
        <ArrowLeft className="w-4 h-4" /> Back to Blog
      </Link>

      <article>
        <header className="mb-8">
          {/* Meta */}
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${catCls}`}>
              <Tag className="w-3 h-3" /> {post.category}
            </span>
            <span className="flex items-center gap-1.5 text-sm text-[#8A9BB0]">
              <Clock className="w-4 h-4" /> {post.readTime}
            </span>
            <time dateTime={post.dateISO} className="text-sm text-[#8A9BB0]">
              {post.date}
            </time>
          </div>

          {/* Title */}
          <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight mb-6">
            {post.title}
          </h1>

          <p className="text-lg text-[#8A9BB0] leading-relaxed pb-8 border-b border-[#1B2331]">
            {post.excerpt}
          </p>
        </header>

        {/* Body */}
        <div className="prose prose-invert max-w-none">
          {renderContent(post.content)}
        </div>

        {/* Footer */}
        <footer className="mt-12 pt-8 border-t border-[#1B2331] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm text-[#8A9BB0]">
            Published by <span className="text-white font-medium">Bio-Sync Academy</span>
          </div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href).catch(() => {});
              toast.success("Link copied to clipboard!");
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 text-sm transition-colors"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
        </footer>
      </article>

      {/* CTA */}
      <div className="mt-8 bg-gradient-to-r from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/25 rounded-2xl p-6 text-center">
        <h3 className="text-white font-bold mb-2">Ready to put this into practice?</h3>
        <p className="text-[#8A9BB0] text-sm mb-4">Drill the NCLEX question bank free — no account required.</p>
        <Link to="/nclex" className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-2.5 rounded-full font-medium text-sm transition-colors">
          Start Practicing Free →
        </Link>
      </div>
    </div>
  );
}
