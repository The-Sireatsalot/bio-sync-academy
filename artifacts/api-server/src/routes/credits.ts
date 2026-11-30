import { Router } from "express";
import type { Request, Response } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { getAuthUserId } from "../lib/auth";
import {
  getBalance,
  transferCredits,
  getTransactionHistory,
  ensureUserCredits,
  deductCredits,
  FREE_MONTHLY_ALLOTMENT,
} from "../lib/credits";
import { storage } from "../stripe/storage";
import { getPlanName } from "../lib/tierLimits";
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

router.get("/credits/balance", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  try {
    await ensureUserCredits(userId);
    const balance = await getBalance(userId);
    const tier = await getPlanName(userId);
    res.json({ ...balance, tier });
  } catch (err: any) {
    req.log.error(err, "credits/balance error");
    res.status(500).json({ error: "Internal error" });
  }
});

router.get("/credits/transactions", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const limit = Math.min(100, Math.max(1, Number(req.query["limit"] ?? 20)));
  const offset = Math.max(0, Number(req.query["offset"] ?? 0));

  try {
    const result = await getTransactionHistory(userId, limit, offset);
    res.json(result);
  } catch (err: any) {
    req.log.error(err, "credits/transactions error");
    res.status(500).json({ error: "Internal error" });
  }
});

router.post("/credits/transfer", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { recipientEmail, recipientUsername, amount } = req.body as {
    recipientEmail?: string;
    recipientUsername?: string;
    amount?: number;
  };

  if (!recipientEmail && !recipientUsername) {
    res.status(400).json({ error: "recipientEmail or recipientUsername is required" });
    return;
  }
  if (!amount || !Number.isInteger(amount) || amount < 45 || amount % 45 !== 0) {
    res.status(400).json({ error: "Transfer amount must be a whole multiple of 45 (minimum 45)" });
    return;
  }

  try {
    let recipientUserId: string | null = null;

    // Try DB lookup first (by email)
    if (recipientEmail) {
      const dbRows = await db.execute(sql`
        SELECT id FROM users WHERE email = ${recipientEmail} LIMIT 1
      `);
      if (dbRows.rows.length > 0) {
        recipientUserId = (dbRows.rows[0] as any).id;
      }
    }

    // Fall back to Clerk lookup (by email or username)
    if (!recipientUserId) {
      try {
        const params: Parameters<typeof clerkClient.users.getUserList>[0] = {};
        if (recipientEmail) params.emailAddress = [recipientEmail];
        else if (recipientUsername) params.username = [recipientUsername];
        const clerkUsers = await clerkClient.users.getUserList(params);
        if (clerkUsers.data.length > 0) {
          recipientUserId = clerkUsers.data[0].id;
        }
      } catch {
      }
    }

    if (!recipientUserId) {
      res.status(404).json({ error: "No user found with that email or username" });
      return;
    }

    if (recipientUserId === userId) {
      res.status(400).json({ error: "You cannot transfer credits to yourself" });
      return;
    }

    await ensureUserCredits(recipientUserId);
    const result = await transferCredits(userId, recipientUserId, amount);
    if (!result.ok) {
      res.status(402).json({ error: result.error });
      return;
    }

    const senderBalance = await getBalance(userId);
    res.json({ ok: true, newPaidBalance: senderBalance.paidBalance });
  } catch (err: any) {
    req.log.error(err, "credits/transfer error");
    res.status(500).json({ error: "Internal error" });
  }
});

// Backward-compat: if a user owns the legacy bulk key they get all per-question keys free.
const LEGACY_PEDIATRICS_KEY = "pediatrics-explanations";
const PED_QUESTION_KEY_PREFIX = "pediatrics-explanation-ped-q";
function isPedQuestionKey(key: string | string[]) {
  return typeof key === "string" && key.startsWith(PED_QUESTION_KEY_PREFIX);
}

// Check whether the authenticated user already owns a feature entitlement.
// Reads from feature_entitlements which has a unique constraint on (user_id, feature_key).
// Legacy compatibility: owning "pediatrics-explanations" counts as owning every
// per-question pediatrics key (students who bought the old bulk unlock aren't re-charged).
router.get("/credits/entitlement/:feature", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const feature = req.params["feature"];
  if (!feature) { res.status(400).json({ error: "feature is required" }); return; }

  try {
    let owned = false;

    // Check the specific feature key first.
    const rows = await db.execute(sql`
      SELECT id FROM feature_entitlements
      WHERE user_id = ${userId}
        AND feature_key = ${feature}
      LIMIT 1
    `);
    owned = rows.rows.length > 0;

    // Legacy compatibility: owning the old bulk "pediatrics-explanations" key
    // grants access to every individual per-question pediatrics key.
    if (!owned && isPedQuestionKey(feature)) {
      const legacyRows = await db.execute(sql`
        SELECT id FROM feature_entitlements
        WHERE user_id = ${userId}
          AND feature_key = ${LEGACY_PEDIATRICS_KEY}
        LIMIT 1
      `);
      owned = legacyRows.rows.length > 0;
    }

    res.json({ owned });
  } catch (err: any) {
    req.log.error(err, "credits/entitlement error");
    res.status(500).json({ error: "Internal error" });
  }
});

// Server-side rationale storage — content is never sent to the client unless
// the user has an active entitlement for that specific feature key.
const FEATURE_RATIONALES: Record<string, string> = {
  "pediatrics-explanation-ped-q1":
    "Nephrotic syndrome is characterized by massive proteinuria (>3.5 g/day), hypoalbuminemia, and generalized edema. Severe periorbital edema with decreased urine output signals worsening protein loss and fluid redistribution — the priority concern. Gross hematuria and tea-colored urine are hallmarks of nephritic syndrome, not nephrotic syndrome. Hypertension can occur in both conditions but is less immediately life-threatening than fluid overload with decreased output. The nurse's priorities include strict I&O, daily weights, skin integrity assessment, and dietary sodium restriction.",
  "pediatrics-explanation-ped-q2":
    "The normal heart rate for a 3-month-old infant is 100–160 bpm. A rate of 86 bpm is bradycardic for this age group and requires immediate provider notification. Documenting a critically abnormal vital sign without escalating is unsafe nursing practice. While a pulse oximeter reading provides additional data, notifying the provider is the priority action. Oxygen administration follows provider orders after assessment. Normal HR ranges by age: newborn 100–160, 1–12 months 80–140, toddler 80–130, preschool 80–120, school-age 70–110, adolescent 60–100.",
  "pediatrics-explanation-ped-q3":
    "A 2-year-old is in Erikson's Autonomy vs. Shame and Doubt stage (ages 1–3). Hospitalization threatens the toddler's sense of control and routine. The most therapeutic intervention is keeping the primary caregiver present and maintaining consistent home routines, which preserves autonomy and reduces shame and doubt. Separation from caregivers increases anxiety at this stage. Initiative vs. Guilt is the preschool stage (3–6 years), not applicable here. Distraction is helpful but does not address the core developmental need as effectively as caregiver presence. Nursing implications: allow choices when possible (e.g., which arm for the IV), maintain consistent schedules, and support rooming-in.",
  "pediatrics-explanation-ped-q4":
    "This presentation — sudden high fever, drooling, muffled 'hot potato' voice, and tripod positioning — is classic acute epiglottitis. Inspecting the oropharynx with a tongue depressor is absolutely contraindicated; it can trigger complete laryngospasm and fatal airway obstruction. The priority is keeping the child calm in a position of comfort, avoiding any oral examination or agitating interventions, and immediately escalating to the provider for emergency airway management (typically by an anesthesiologist or otolaryngologist in the OR). Nebulized epinephrine is the treatment for croup (inspiratory stridor, barking cough, low-grade fever, no drooling), not epiglottitis. Cool-mist tents can worsen agitation.",
  "pediatrics-explanation-ped-q5":
    "This is a hypercyanotic 'Tet spell.' The immediate priority is the knee-to-chest (squatting) position, which increases systemic vascular resistance, reduces the right-to-left shunt across the VSD, and improves pulmonary blood flow — rapidly reversing the cyanosis. Oxygen is a useful adjunct but is NOT the first action; positioning must occur simultaneously or first. IV morphine (to reduce hyperpnea and agitation) and IV propranolol may be ordered but are secondary to positioning. An ECG does not address the acute hemodynamic emergency. Prolonged Tet spells that don't respond to positioning require IV morphine, IV propranolol, IV phenylephrine, and ultimately surgical repair.",
  "pediatrics-explanation-ped-q6":
    "Safe calculation: minimum daily dose = 25 mg/kg/day × 20 kg = 500 mg/day; maximum = 50 mg/kg/day × 20 kg = 1,000 mg/day. Ordered daily dose = 300 mg × 3 doses = 900 mg/day. 900 mg/day falls within the 500–1,000 mg/day safe range — administer as ordered. Always calculate the TOTAL daily dose (not just the per-dose amount) against the weight-based range before any pediatric medication administration. Document this safety check. If the ordered dose were outside the range, the nurse would hold and contact the prescriber — never administer half a dose or split doses without an order.",
  "medsurg-explanation-ms-q1":
    "The ABG shows pH < 7.35 (acidosis) with an elevated PaCO₂ of 58 mmHg — the primary problem is CO₂ retention, making this respiratory acidosis. The HCO₃⁻ is normal (24 mEq/L), confirming there is no metabolic compensation yet (acute process). In narcotic overdose, hypoventilation leads to CO₂ accumulation. Priority interventions include naloxone (opioid reversal) and preparation for mechanical ventilation if the patient cannot maintain airway patency. Sodium bicarbonate treats metabolic acidosis (low HCO₃⁻), not respiratory acidosis. Respiratory alkalosis would show a low PaCO₂ with elevated pH. Metabolic alkalosis would show high HCO₃⁻ with high pH.",
  "medsurg-explanation-ms-q2":
    "Hyperkalemia (K⁺ > 5.0 mEq/L) classically presents on ECG with tall, narrow, peaked (tented) T-waves as the earliest finding, followed by widened QRS complexes, and ultimately sine-wave pattern and ventricular fibrillation if untreated. Calcium gluconate is the priority drug — it stabilizes the cardiac cell membrane (cardioprotective effect) within minutes, without lowering serum potassium, buying time for potassium-lowering interventions (insulin + dextrose, sodium polystyrene sulfonate, dialysis). Prominent U-waves and flat T-waves are hallmarks of hypokalemia, which would be treated with potassium supplementation — never via IV push. Administering more potassium to a hyperkalemic patient is life-threatening.",
  "medsurg-explanation-ms-q3":
    "This rhythm describes complete (third-degree) heart block — the atria and ventricles beat independently, with no conduction between them. The ventricular escape rate of 32 bpm with hemodynamic instability (hypotension, diaphoresis) is a life-threatening bradyarrhythmia requiring immediate intervention. Per ACLS guidelines, the priority is transcutaneous (external) pacing while simultaneously preparing atropine (0.5 mg IV every 3–5 min, up to 3 mg) as a temporary bridge. Transvenous pacing should be arranged urgently. Adenosine terminates SVT by blocking the AV node — it would worsen complete heart block. Synchronized cardioversion is for tachyarrhythmias, not bradyarrhythmias. Amiodarone is an antiarrhythmic for tachydysrhythmias.",
  "medsurg-explanation-ms-q4":
    "Patient A fits Hyperosmolar Hyperglycemic State (HHS): extreme hyperglycemia, markedly elevated serum osmolality (> 320 mOsm/kg), absent ketones (residual insulin prevents lipolysis), and severe dehydration. Priority is aggressive IV fluid resuscitation (0.9% NS, then 0.45% NS) — fluid deficits can reach 8–10 liters. Patient B fits DKA: hyperglycemia with ketoacidosis (positive ketones, metabolic acidosis with pH < 7.30, HCO₃⁻ < 18). For DKA, priority interventions are IV fluids (0.9% NS) AND IV regular insulin infusion. IV sodium bicarbonate is reserved only for severe DKA (pH < 6.9) — it is not routine. Insulin is introduced after the first liter of NS in DKA, and only after fluids are initiated in HHS (to prevent cardiovascular collapse).",
  "medsurg-explanation-ms-q5":
    "This patient presents with classic ischemic stroke symptoms within the 4.5-hour thrombolytic window (onset 1.5 hours ago, CT negative for hemorrhage). The absolute priority is facilitating rapid evaluation for and administration of IV alteplase (tPA) — 'time is brain.' The American Heart Association guideline target is door-to-needle time ≤ 60 minutes. For patients eligible for tPA, BP must be < 185/110 mmHg before administration; aggressive reduction to < 140/90 mmHg before tPA is not indicated and can be harmful by reducing perfusion to ischemic penumbra. HOB elevation to 30 degrees is indicated for hemorrhagic stroke and increased ICP — for ischemic stroke, HOB is typically flat to improve cerebral perfusion unless aspiration risk exists. Heparin is not a first-line acute ischemic stroke treatment.",
  "medsurg-explanation-ms-q6":
    "This patient meets septic shock criteria: suspected infection, hemodynamic instability despite fluid resuscitation, and elevated serum lactate (> 4 mmol/L correlates with tissue hypoperfusion). The Surviving Sepsis Campaign 1-Hour Bundle includes: (1) measure lactate — done (5.2 mmol/L); (2) obtain blood cultures before antibiotics — done; (3) administer broad-spectrum IV antibiotics immediately; (4) administer 30 mL/kg crystalloid bolus for hypotension or lactate ≥ 4 — in progress; (5) start vasopressors (norepinephrine is first-choice) to maintain MAP ≥ 65 mmHg if fluids fail. Norepinephrine is preferred over dopamine in septic shock (less arrhythmogenic, better outcomes). Epinephrine IM is first-line for anaphylactic shock, not septic shock. Fluid restriction would worsen septic shock, which involves vasodilation and capillary leak causing relative hypovolemia.",
  "medsurg-explanation-ms-q7":
    "CN III constricts the pupil. A fixed, dilated pupil can mean brain compression or rising intracranial pressure, so notify the provider immediately. Waiting or routine checks delay care.",
  "medsurg-explanation-ms-q8":
    "An intact gag reflex does not mean a safe swallow. With deficits in CN V, VII, IX, X, or XII, keep the patient NPO and use aspiration precautions until a formal swallow screen is done per facility policy. Aspiration can be silent.",
  "medsurg-explanation-ms-q9":
    "In Bell's palsy (CN VII), the forehead is involved on the affected side. In a stroke, the forehead is spared. Stroke is an emergency: activate the stroke process. Inability to close the eye, taste change, and ear pain are more typical of Bell's palsy.",
  "medsurg-explanation-ms-q10":
    "CN XII moves the tongue. The strong side pushes the tongue toward the weak side, so the tongue points toward the weak (left) side. CN XI moves the shoulders and head, and CN X lifts the uvula and palate.",
  "medmath-explanation-mm-q1":
    "D/H × V = (375 mg ÷ 250 mg) × 5 mL = 1.5 × 5 = 7.5 mL. Always confirm the Desired dose and the Have dose are in the same unit before applying the formula. In this case both are in mg, so no unit conversion is needed. Administering 5 mL would deliver only 250 mg (the 'Have' dose), not the ordered 375 mg. 10 mL would deliver 500 mg — a 33% overdose. Rounding rule: one decimal place — the pre-rounded result is exactly 7.5 mL, which is already at one decimal precision; clinical practice reports oral suspension volumes to the nearest 0.1 mL to allow accurate measurement in an oral syringe.",
  "medmath-explanation-mm-q2":
    "Formula: gtt/min = (Volume [mL] × Drop Factor) ÷ Time [min]. Time in minutes = 4 hours × 60 min/hr = 240 minutes. gtt/min = (500 × 15) ÷ 240 = 7,500 ÷ 240 = 31.25. Rounding rule: whole number — the pre-rounded result is 31.25 gtt/min; drops must always be rounded to the nearest whole number because you cannot deliver a fraction of a drop, making the administered rate 31 gtt/min. Using microdrip tubing (60 gtt/mL) would yield 125 gtt/min — far too fast to count accurately at the bedside, confirming macrodrip is the correct choice here.",
  "medmath-explanation-mm-q3":
    "Step 1 — Concentration: 4 mg ÷ 250 mL = 0.016 mg/mL = 16 mcg/mL. Step 2 — Apply master drip formula: mL/hr = (mcg/kg/min × kg × 60) ÷ Concentration (mcg/mL) = (0.05 × 80 × 60) ÷ 16 = 240 ÷ 16 = 15 mL/hr. Rounding rule: whole number — the pre-rounded result is exactly 15 mL/hr; infusion pumps are programmed in whole mL/hr increments, so no fractional rounding is needed here, but any non-integer result must be rounded to the nearest whole mL/hr. Norepinephrine must always be infused via a central venous catheter; the titration goal is MAP ≥ 65 mmHg.",
  "medmath-explanation-mm-q4":
    "Safe dose range calculation: Minimum = 0.05 mg/kg × 15 kg = 0.75 mg/dose; Maximum = 0.1 mg/kg × 15 kg = 1.5 mg/dose. The ordered dose of 2.5 mg exceeds the maximum safe dose of 1.5 mg — hold and notify the prescriber immediately. Rounding rule: not applicable for this question — the answer involves a safety decision, not a dose calculation; no numeric rounding is performed. Morphine is a PINCH high-alert medication requiring an independent double-check by two RNs. Administering half an unsafe dose without a provider order is outside nursing scope and still potentially harmful.",
  "medmath-explanation-mm-q5":
    "Parkland formula: 4 mL × 70 kg × 40% TBSA = 11,200 mL total over 24 hours. The first 50% (5,600 mL) is given in the first 8 hours from the TIME OF INJURY, not from hospital arrival. Because 2 hours have already elapsed, only 6 hours remain for the first-8-hour period — the nurse must increase the rate to deliver 5,600 mL over the remaining 6 hours (≈933.3 mL/hr). Rounding rule: whole number — the pre-rounded rate is 933.3 mL/hr; infusion pumps are programmed in whole mL/hr, so the nurse sets 933 mL/hr and reassesses urine output (target 0.5–1.0 mL/kg/hr) as the definitive resuscitation endpoint. Lactated Ringer's is the fluid of choice.",
  "medmath-explanation-mm-q6":
    "The order '5.0 units' contains a trailing zero (the '.0' after 5). Per ISMP and Joint Commission safety standards, trailing zeros must never be used with medication doses — '5.0' can be misread as '50' if the decimal point is faint or smudged, causing a 10-fold overdose. The order should be rewritten as '5 units.' Additionally, the abbreviation 'U' for units is on the Do-Not-Use list because 'U' can be misread as '0,' turning 5U into 50. Rounding rule: not applicable — this question tests documentation safety rather than a numeric calculation; no arithmetic rounding is performed. Insulin (regular) IS appropriate subcut and as a 'now' dose, but the trailing zero must be corrected before administration.",
  "pharmacology-explanation-pharm-q1":
    "The presentation is ACE inhibitor–induced angioedema — a life-threatening airway emergency caused by bradykinin accumulation. The immediate priorities are stopping lisinopril, continuous airway assessment with emergency escalation (rapid response/provider, anticipating possible intubation), and giving IM epinephrine for the threatened airway while definitive airway management is mobilized; because the reaction is bradykinin-mediated rather than histamine-mediated, epinephrine and antihistamines may be less effective than in anaphylaxis, which makes early airway protection even more critical. Diphenhydramine alone is not adequate because histamine is not the primary mediator. Switching to an ARB is inappropriate acutely, and ARBs carry a small cross-reactivity risk. Ice packs without airway intervention are dangerously inadequate.",
  "pharmacology-explanation-pharm-q2":
    "Rapid-acting insulins (lispro, aspart) are high-alert medications. Hospital policy requires an independent double-check by two RNs — verifying the type, concentration, and drawn units — before administration to prevent fatal dosing errors. HbA1c is a long-term glycemic marker, not a pre-dose safety check. Sliding-scale orders from prior shifts are not current. MAR documentation occurs after administration, not before.",
  "pharmacology-explanation-pharm-q3":
    "MAOIs block the enzyme that metabolizes tyramine. Eating tyramine-rich foods (aged cheeses, cured meats, red wine) can trigger a life-threatening hypertensive crisis. A BP of 198/114 with severe headache and flushing is the classic presentation. The priority is immediate provider notification for emergency antihypertensive treatment (e.g., phentolamine IV). Acetaminophen does not treat hypertensive emergencies. Holding the next dose does not address the acute crisis. Patient education is important but is not the priority intervention right now.",
  "pharmacology-explanation-pharm-q4":
    "Aminoglycosides (gentamicin, tobramycin, amikacin) are directly nephrotoxic. A doubling of serum creatinine is a significant indicator of acute kidney injury and requires the dose to be held while the provider is notified — the drug may need to be dose-adjusted or discontinued. Mild nausea is a common, non-urgent side effect. A WBC trending toward normal suggests antibiotic efficacy. A trough within the therapeutic range is expected and safe.",
  "pharmacology-explanation-pharm-q5":
    "The patient has developed oral candidiasis (thrush), a common side effect of inhaled corticosteroids caused by local immunosuppression in the oropharynx. The standard prevention and management instruction is to rinse the mouth with water and spit (never swallow) after every ICS dose to remove residual drug from the oral mucosa. Changing the dosing schedule does not prevent local deposition. Antifungal gargle before the dose would be washed away by the inhaler; an antifungal may be needed to treat existing thrush, but that requires a provider order. Reducing the dose without provider guidance is unsafe.",
  "medmath-explanation-mm-q7":
    "Dimensional analysis (also called factor-label or unit-factor method) is the preferred methodology for multi-step IV drip calculations because it chains units end-to-end so every conversion cancels explicitly: (1,200 units/hr) × (250 mL / 25,000 units) = (1,200 × 250) / 25,000 mL/hr = 300,000 / 25,000 = 12 mL/hr. Each fraction is set up so unwanted units cancel, leaving only the target unit (mL/hr), which dramatically reduces setup errors when two or more conversion steps are required. The ratio-proportion method works for single-step problems but becomes error-prone when units must be converted across multiple fractions. The basic D/H×V formula assumes a single concentration and cannot accommodate unit mismatches without additional steps. Rounding rule: whole number — the pre-rounded result is exactly 12 mL/hr; infusion pumps are programmed in whole mL/hr increments, so no fractional rounding is needed here, but any non-integer intermediate result must be carried to full precision and only rounded at the final answer.",
};

// Server-side allowlist of feature keys and their exact credit costs.
// Clients supply a reason key only; cost is always resolved server-side.
// Add new knowledge-hub features here as they ship.
const FEATURE_COSTS: Record<string, number> = {
  "pediatrics-explanation-ped-q1": 1,
  "pediatrics-explanation-ped-q2": 1,
  "pediatrics-explanation-ped-q3": 1,
  "pediatrics-explanation-ped-q4": 1,
  "pediatrics-explanation-ped-q5": 1,
  "pediatrics-explanation-ped-q6": 1,
  "medsurg-explanation-ms-q1": 1,
  "medsurg-explanation-ms-q2": 1,
  "medsurg-explanation-ms-q3": 1,
  "medsurg-explanation-ms-q4": 1,
  "medsurg-explanation-ms-q5": 1,
  "medsurg-explanation-ms-q6": 1,
  "medsurg-explanation-ms-q7": 1,
  "medsurg-explanation-ms-q8": 1,
  "medsurg-explanation-ms-q9": 1,
  "medsurg-explanation-ms-q10": 1,
  "medmath-explanation-mm-q1": 1,
  "medmath-explanation-mm-q2": 1,
  "medmath-explanation-mm-q3": 1,
  "medmath-explanation-mm-q4": 1,
  "medmath-explanation-mm-q5": 1,
  "medmath-explanation-mm-q6": 1,
  "medmath-explanation-mm-q7": 1,
  "pharmacology-explanation-pharm-q1": 1,
  "pharmacology-explanation-pharm-q2": 1,
  "pharmacology-explanation-pharm-q3": 1,
  "pharmacology-explanation-pharm-q4": 1,
  "pharmacology-explanation-pharm-q5": 1,
};

// Returns the rationale text for a named feature, but ONLY if the authenticated user
// holds a valid entitlement. Never sends rationale text to unauthenticated users or
// users who have not yet consumed the associated credit.
router.get("/credits/rationale/:feature", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const featureParam = req.params["feature"];
  if (!featureParam || typeof featureParam !== "string") {
    res.status(400).json({ error: "feature is required" });
    return;
  }
  const feature: string = featureParam;

  const rationale = FEATURE_RATIONALES[feature];
  if (!rationale) { res.status(404).json({ error: "No rationale found for this feature" }); return; }

  try {
    // Check specific entitlement
    const rows = await db.execute(sql`
      SELECT id FROM feature_entitlements
      WHERE user_id = ${userId}
        AND feature_key = ${feature}
      LIMIT 1
    `);
    let owned = rows.rows.length > 0;

    // Legacy compatibility: owning the old bulk "pediatrics-explanations" key also grants access
    if (!owned && isPedQuestionKey(feature)) {
      const legacyRows = await db.execute(sql`
        SELECT id FROM feature_entitlements
        WHERE user_id = ${userId}
          AND feature_key = ${LEGACY_PEDIATRICS_KEY}
        LIMIT 1
      `);
      owned = legacyRows.rows.length > 0;
    }

    if (!owned) {
      res.status(403).json({ error: "Entitlement not found — unlock this feature first" });
      return;
    }

    res.json({ rationale });
  } catch (err: any) {
    req.log.error(err, "credits/rationale error");
    res.status(500).json({ error: "Internal error" });
  }
});

// Generic credit consumption endpoint for feature unlocks (e.g. knowledge hub explanations).
//
// Atomicity guarantee: runs in a single READ COMMITTED transaction with explicit row-level
// locking. The unique index on feature_entitlements(user_id, feature_key) enforces
// at-most-one entitlement per user per feature. Critical section:
//   1. SELECT ... FOR UPDATE on user_credits — serializes concurrent balance access.
//   2. INSERT INTO feature_entitlements ON CONFLICT DO NOTHING RETURNING id.
//      - One concurrent winner gets RETURNING row → proceeds to deduct.
//      - Loser sees no row (conflict) → returns alreadyOwned with no charge.
//   3. Deduct credits within the same transaction and COMMIT atomically.
//
// Two concurrent requests for the same feature: the row lock in step 1 and the unique
// constraint in step 2 together prevent double-charge without requiring SERIALIZABLE isolation.
router.post("/credits/consume", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { reason } = req.body as { reason?: string };

  if (!reason || typeof reason !== "string") {
    res.status(400).json({ error: "reason is required" });
    return;
  }

  const featureKey = reason;

  // Derive cost from server-side allowlist — client never controls the price.
  const amount = FEATURE_COSTS[featureKey];
  if (amount === undefined) {
    res.status(400).json({ error: `Unknown feature: ${featureKey}` });
    return;
  }

  await ensureUserCredits(userId);

  // Legacy compatibility: if this is a per-question pediatrics key and the user
  // already owns the old bulk "pediatrics-explanations" entitlement, grant access
  // without a new charge.
  if (isPedQuestionKey(featureKey)) {
    const legacyRows = await db.execute(sql`
      SELECT id FROM feature_entitlements
      WHERE user_id = ${userId}
        AND feature_key = ${LEGACY_PEDIATRICS_KEY}
      LIMIT 1
    `);
    if (legacyRows.rows.length > 0) {
      // Silently upsert the per-question entitlement so future checks are fast.
      await db.execute(sql`
        INSERT INTO feature_entitlements (id, user_id, feature_key, granted_at)
        VALUES (gen_random_uuid(), ${userId}, ${featureKey}, now())
        ON CONFLICT (user_id, feature_key) DO NOTHING
      `);
      res.json({ ok: true, alreadyOwned: true });
      return;
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Lock the credits row to prevent concurrent balance modifications.
    const balanceRow = await client.query(
      `SELECT free_balance, paid_balance
       FROM user_credits WHERE user_id = $1 FOR UPDATE`,
      [userId],
    );
    const row = balanceRow.rows[0] as { free_balance: number; paid_balance: number } | undefined;
    const freeBalance = Number(row?.free_balance ?? 0);
    const paidBalance = Number(row?.paid_balance ?? 0);
    const totalBalance = freeBalance + paidBalance;

    // 2. Attempt to claim the entitlement atomically.
    const entitlementResult = await client.query(
      `INSERT INTO feature_entitlements (id, user_id, feature_key, granted_at)
       VALUES (gen_random_uuid(), $1, $2, now())
       ON CONFLICT (user_id, feature_key) DO NOTHING
       RETURNING id`,
      [userId, featureKey],
    );

    if (entitlementResult.rows.length === 0) {
      // Another request (or a prior session) already claimed this entitlement.
      await client.query("COMMIT");
      res.json({ ok: true, alreadyOwned: true });
      return;
    }

    // 3. Check balance now that we hold the lock.
    if (totalBalance < amount) {
      // Roll back the entitlement insert so the user can try again when topped up.
      await client.query("ROLLBACK");
      res.status(402).json({
        error: "Insufficient credits",
        creditsNeeded: amount,
        creditsAvailable: totalBalance,
      });
      return;
    }

    // 4. Deduct credits atomically (same transaction, same lock).
    const freeDeduct = Math.min(freeBalance, amount);
    const paidDeduct = Math.max(0, amount - freeBalance);

    await client.query(
      `UPDATE user_credits
       SET free_balance = free_balance - $1,
           paid_balance = paid_balance - $2,
           updated_at = now()
       WHERE user_id = $3`,
      [freeDeduct, paidDeduct, userId],
    );

    await client.query(
      `INSERT INTO credit_transactions (id, user_id, amount, type, action, metadata, created_at)
       VALUES (gen_random_uuid(), $1, $2, 'deduction', 'feature_unlock', $3, now())`,
      [userId, -amount, JSON.stringify({ reason: featureKey })],
    );

    await client.query("COMMIT");

    res.json({
      ok: true,
      alreadyOwned: false,
      newFreeBalance: freeBalance - freeDeduct,
      newPaidBalance: paidBalance - paidDeduct,
    });
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    req.log.error(err, "credits/consume error");
    res.status(500).json({ error: "Internal error" });
  } finally {
    client.release();
  }
});

// NOTE: /credits/init was removed. Free credit initialization is performed
// exclusively by the Clerk user.created webhook (Google OAuth only), which is
// the authoritative source of truth for first-time credit grants.

export default router;
