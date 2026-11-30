import 
{

 Router, type Request, type Response 
}

 from "express"
;


import 
{

 randomBytes 
}

 from "crypto"
;


import 
{

 db 
}

 from "@workspace/db"
;


import {
  pathways, pathwayModules, pathwaySteps, pathwayStepProgress, users,
} from "@workspace/db/schema";


import 
{

 eq, and, isNull, inArray, sql 
}

 from "drizzle-orm"
;


import 
{

 insertPathway, loadFullPathway, computeUnlockState, type PathwayModuleInput, type PathwayStepInput 
}

 from "../lib/pathwayDb"
;


import 
{

 verifyAnswer 
}

 from "../lib/medMath/verify"
;


import type 
{

 MedMathProblem, MedMathCategory 
}

 from "../lib/medMath/types"
;


import 
{

 recordActivity 
}

 from "../lib/streak"
;


import 
{

 getAuthUserId 
}

 from "../lib/auth"
;

import 
{
 adminSettings 
}
 from "../lib/adminSettings"
;


import 
{

 isAdmin 
}

 from "../lib/admin"
;


const router = Router()
;


/**
 * Strip answer-key fields from a med_math stone's metadata before delivering it
 * to the client. The student only sees prompt/display-safe data (stem, question,
 * formula, unit, step labels/descriptions). The correct answer, worked
 * calculations, and correctOption are withheld until grading via
 * POST /pathways/:id/grade-med-math/:stepId.
 */
function sanitizeMedMathMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  // Display-safe fields
  for (const k of ["id", "category", "difficulty", "stem", "question", "answerType", "formula", "unit", "roundingRule", "tolerance", "options"]) {
    if (k in meta) safe[k] = meta[k];
  }
  // Steps: keep label + description only — strip calculation and result
  if (Array.isArray(meta.steps)) {
    safe.steps = (meta.steps as Array<Record<string, unknown>>).map((s) => ({
      label: s.label,
      description: s.description,
    }));
  }
  // answer, correctOption, isSeed deliberately excluded
  return safe;
}

// ─── Official demo pathway seed data ──────────────────────────────────────────

const OFFICIAL_PATHWAY_SEED: { id: string; title: string; description: string; category: string; difficulty: string; modules: PathwayModuleInput[] } = {
  id: "demo",
  title: "Beta-Blockers Mastery",
  description: "Master beta-blocker pharmacology for the NCLEX exam — mechanism, indications, and nursing care.",
  category: "Pharmacology",
  difficulty: "Intermediate",
  modules: [
    {
      id: "m1",
      title: "Mechanism of Action",
      minQuizScore: 70,
      steps: [
        {
          id: "s1", type: "lesson", title: "How Beta-Blockers Work",
          content: `Beta-blockers (beta-adrenergic antagonists) work by blocking the effects of epinephrine (adrenaline) on beta-adrenergic receptors.

**Beta-1 receptors** are found primarily in the heart. When blocked:
- Heart rate decreases (negative chronotropy)
- Force of contraction decreases (negative inotropy)
- Blood pressure decreases

**Beta-2 receptors** are found in the lungs, blood vessels, and liver. Non-selective beta-blockers (like propranolol) also block these, which can cause:
- Bronchoconstriction (concern in asthma/COPD)
- Peripheral vasoconstriction
- Masked hypoglycemia symptoms

**Cardioselective** beta-blockers (metoprolol, atenolol) preferentially block beta-1 receptors at therapeutic doses, reducing pulmonary side effects.`,
        },
        {
          id: "s2", type: "quiz", title: "Quick Check",
          question: "A patient with asthma needs a beta-blocker. Which agent is MOST appropriate?",
          options: ["Propranolol", "Metoprolol", "Carvedilol", "Labetalol"],
          correct: 1,
        },
        {
          id: "s2b", type: "lesson", title: "Selective vs. Non-Selective Agents",
          content: `Beta-blockers are classified by which receptors they block, and this matters clinically.

**Cardioselective (beta-1 selective):** metoprolol, atenolol, bisoprolol, esmolol
- Preferred in patients with reactive airway disease
- Selectivity is dose-dependent — high doses can lose selectivity and block beta-2 too

**Non-selective (block both beta-1 and beta-2):** propranolol, nadolol, timolol, sotalol
- Avoid in asthma/COPD due to bronchoconstriction risk
- Propranolol crosses the blood-brain barrier well, making it useful for migraine prophylaxis and tremor

**Mixed alpha/beta blockers:** carvedilol, labetalol
- Also block alpha-1 receptors, causing additional vasodilation
- Useful in heart failure (carvedilol) and hypertensive emergencies (labetalol)`,
        },
        {
          id: "s2c", type: "quiz", title: "Selectivity Check",
          question: "Which beta-blocker also blocks alpha-1 receptors, making it useful for hypertensive emergencies?",
          options: ["Atenolol", "Metoprolol", "Labetalol", "Bisoprolol"],
          correct: 2,
        },
      ],
    },
    {
      id: "m2",
      title: "Clinical Indications",
      minQuizScore: 70,
      steps: [
        {
          id: "s3", type: "lesson", title: "When to Use Beta-Blockers",
          content: `Beta-blockers are used across a wide range of cardiovascular and non-cardiovascular conditions.

**Primary cardiovascular indications:**
- Hypertension (especially with concurrent heart disease)
- Heart failure with reduced ejection fraction (HFrEF) — use carvedilol, metoprolol succinate, or bisoprolol
- Acute MI and post-MI management
- Angina pectoris
- Atrial fibrillation / flutter (rate control)

**Non-cardiovascular uses:**
- Migraine prophylaxis (propranolol)
- Performance anxiety and stage fright (propranolol)
- Hyperthyroidism (symptom control)
- Essential tremor
- Portal hypertension (propranolol to reduce varices risk)

**Key nursing insight:** In heart failure, beta-blockers are counterintuitive — they are started at very low doses when the patient is stable (not in acute decompensation) and titrated slowly.`,
        },
        {
          id: "s4", type: "quiz", title: "Indications Check",
          question: "A nurse is caring for a patient with HFrEF. Which beta-blocker is approved for this indication?",
          options: ["Atenolol", "Metoprolol tartrate", "Carvedilol", "Nadolol"],
          correct: 2,
        },
        {
          id: "s4b", type: "lesson", title: "Beta-Blockers in Special Populations",
          content: `Beta-blocker selection and dosing must be adjusted for certain patient populations.

**Older adults:** more sensitive to bradycardia and orthostatic hypotension — start low, go slow, monitor for falls.

**Diabetic patients:** beta-blockers (especially non-selective agents) can mask the adrenergic warning signs of hypoglycemia (tachycardia, tremor). Diaphoresis usually remains, so teach patients to watch for that instead.

**Pregnancy:** labetalol is a preferred agent for hypertensive disorders of pregnancy (preeclampsia); atenolol is generally avoided due to fetal growth restriction risk.

**Renal/hepatic impairment:** agents that are renally cleared (atenolol, nadolol) may need dose reduction in kidney disease; hepatically metabolized agents (metoprolol, propranolol, carvedilol) may need adjustment in liver disease.`,
        },
        {
          id: "s4c", type: "quiz", title: "Special Populations Check",
          question: "Which beta-blocker is preferred for treating hypertension in a pregnant patient with preeclampsia?",
          options: ["Atenolol", "Labetalol", "Nadolol", "Propranolol"],
          correct: 1,
        },
      ],
    },
    {
      id: "m3",
      title: "Nursing Considerations & Safety",
      minQuizScore: 70,
      steps: [
        {
          id: "s5", type: "lesson", title: "Assessment, Side Effects & Patient Teaching",
          content: `**Before giving a beta-blocker, always assess:**
- Heart rate — hold if HR < 60 bpm (per facility policy)
- Blood pressure — hold if SBP < 90 mmHg
- Respiratory status — caution with asthma/COPD

**Common side effects:**
- Bradycardia, hypotension
- Fatigue, dizziness
- Cold extremities (vasoconstriction)
- Erectile dysfunction
- Bronchoconstriction (non-selective agents)
- Masking of hypoglycemia signs (tachycardia masked — diaphoresis still present)

**Critical: Never abruptly stop beta-blockers.** Rebound hypertension and angina can occur. Taper slowly.

**Patient teaching points:**
- Take pulse before each dose — call provider if < 60
- Do not stop medication without provider approval
- Change positions slowly to prevent orthostatic hypotension
- Avoid OTC cold medicines with decongestants (raise BP)
- Diabetic patients: monitor glucose carefully`,
        },
        {
          id: "s6", type: "quiz", title: "Safety Check",
          question: "A patient taking metoprolol is diabetic. Which side effect is of GREATEST concern for this patient?",
          options: [
            "Constipation from slowed GI motility",
            "Masking of hypoglycemia symptoms such as tachycardia",
            "Increased urinary frequency",
            "Photosensitivity reactions",
          ],
          correct: 1,
        },
        {
          id: "s6b", type: "lesson", title: "Discontinuation & Overdose Management",
          content: `**Abrupt discontinuation syndrome:** stopping a beta-blocker suddenly can cause rebound tachycardia, hypertension, and worsening angina due to upregulated beta-receptors during chronic blockade. Always taper the dose over 1-2 weeks under provider supervision.

**Beta-blocker overdose/toxicity signs:**
- Severe bradycardia and hypotension
- Heart block on ECG
- Altered mental status, seizures (with lipophilic agents like propranolol)
- Hypoglycemia (especially in children)

**Treatment of severe toxicity:** IV glucagon is the antidote of choice because it increases cAMP through a receptor pathway independent of the blocked beta-receptor. Atropine, IV fluids, and vasopressors may also be used.

**Documentation & handoff:** always report the patient's baseline heart rate/BP and any recent dose changes during shift handoff, since beta-blocker effects build gradually.`,
        },
        {
          id: "s6c", type: "quiz", title: "Discontinuation & Toxicity Check",
          question: "A nurse discovers a patient has not received their scheduled metoprolol doses for the last 3 days. What is the priority concern?",
          options: [
            "The patient may develop rebound hypertension and tachycardia",
            "The patient will require a higher maintenance dose going forward",
            "The medication will need to be restarted at a lower dose only if the patient is over 65",
            "There is no clinical concern since beta-blockers have no withdrawal effect",
          ],
          correct: 0,
        },
      ],
    },
  ],
};

let seedPromise: Promise<void> | null = null;
function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = insertPathway({ ...OFFICIAL_PATHWAY_SEED, status: "official" }).catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

router.get("/pathways", async (req: Request, res: Response) => {
  await ensureSeeded();
  const userId = getAuthUserId(req);

  const allPathways = await db.select().from(pathways);
  const modules = await db.select().from(pathwayModules);
  const steps = await db.select().from(pathwaySteps);

  const list = allPathways
    .filter(p =>
      p.status === "official" ||
      p.status === "community" ||
      ((p.status === "ai-generated" || p.status === "pending") && p.userId === userId),
    )
    .map(p => {
      const pModules = modules.filter(m => m.pathwayId === p.id);
      const stepCount = pModules.reduce((acc, m) => acc + steps.filter(s => s.moduleId === m.id).length, 0);
      return {
        id: p.id, title: p.title, description: p.description,
        category: p.category ?? "Custom", difficulty: p.difficulty ?? "Intermediate",
        status: p.status, moduleCount: pModules.length, lessonCount: stepCount,
        createdAt: p.createdAt?.toISOString?.() ?? undefined,
        sourceFiles: p.sourceFiles ?? undefined,
      };
    })
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

  res.json({ pathways: list });
});

// GET /pathways/community-stats — aggregate correct rates per pathway (min 5 scored attempts)
// Scoped to official/community pathways only — this endpoint is unauthenticated,
// so it must never surface aggregate data tied to a private (student-owned,
// ai-generated) pathway id, even in the anonymized "total/correctRate" shape.
router.get("/pathways/community-stats", async (_req: Request, res: Response) => {
  if (!adminSettings.contentDiscovery) {
    res.status(503).json({ error: "Community content discovery is currently disabled by an administrator." });
    return;
  }
  const rawStats = await db.execute<{ pathway_id: string; total: number; correct_count: number }>(sql`
    SELECT p.pathway_id,
           p.total::int                                  AS total,
           p.correct_count::int                           AS correct_count
    FROM (
      SELECT pathway_id,
             COUNT(*)                                     AS total,
             COUNT(*) FILTER (WHERE correct = true)        AS correct_count
      FROM   pathway_step_progress
      WHERE  correct IS NOT NULL
      GROUP  BY pathway_id
      HAVING COUNT(*) >= 5
    ) p
    JOIN pathways ON pathways.id = p.pathway_id
    WHERE pathways.status IN ('official', 'community')
  `);

  const stats: Record<string, { total: number; correctRate: number; label: string }> = {};
  for (const row of rawStats.rows) {
    const rate = Math.round((row.correct_count / row.total) * 100);
    stats[row.pathway_id] = {
      total: row.total,
      correctRate: rate,
      label: rate >= 75 ? "Easy" : rate >= 50 ? "Moderate" : "Challenging",
    };
  }
  res.json({ stats });
});

router.get("/pathways/:id", async (req: Request, res: Response) => {
  await ensureSeeded();
  const id = req.params.id as string;
  const pathway = await loadFullPathway(id);
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }

  const userId = getAuthUserId(req);

  // AI-generated pathways are private to their owner — official/community
  // pathways remain publicly viewable. Prevents IDOR access to another
  // user's generated content just by guessing/knowing its id.
  if ((pathway.status === "ai-generated" || pathway.status === "pending") && pathway.userId !== userId) {
    res.status(404).json({ error: "Pathway not found" });
    return;
  }

  let completedStepIds: string[] = [];
  let quizResults: Record<string, boolean> = {};
  if (userId) {
    const progress = await db.select().from(pathwayStepProgress)
      .where(and(eq(pathwayStepProgress.userId, userId), eq(pathwayStepProgress.pathwayId, id)));
    completedStepIds = progress.filter(p => p.completed).map(p => p.stepId);
    quizResults = Object.fromEntries(progress.filter(p => p.correct !== null).map(p => [p.stepId, !!p.correct]));
  }

  res.json({
    ...pathway,
    createdAt: pathway.createdAt?.toISOString?.() ?? undefined,
    modules: pathway.modules.map(m => ({
      ...m,
      steps: m.steps.map(s => ({
        ...s,
        // Redact answer-key fields from med_math stone metadata.
        // The correct answer, worked steps (calculation/result), and correctOption
        // must not reach the client before submission — grading is done server-side
        // via POST /pathways/:id/grade-med-math/:stepId which reads from this metadata.
        metadata: s.type === "med_math" && s.metadata
          ? sanitizeMedMathMetadata(s.metadata)
          : s.metadata,
        completed: completedStepIds.includes(s.id),
        lastCorrect: quizResults[s.id],
      })),
    })),
  });
});

// GET progress summary — completed steps + per-module quiz scores + unlock state
router.get("/pathways/:id/progress", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = req.params.id as string;

  const pathway = await loadFullPathway(id);
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }

  // Same ownership rule as GET /pathways/:id — private ai-generated pathways
  // must 404 for non-owners on every id-addressable route, not just the
  // detail fetch, or the id becomes an IDOR surface via the progress APIs.
  if ((pathway.status === "ai-generated" || pathway.status === "pending") && pathway.userId !== userId) {
    res.status(404).json({ error: "Pathway not found" });
    return;
  }

  const progress = await db.select().from(pathwayStepProgress)
    .where(and(eq(pathwayStepProgress.userId, userId), eq(pathwayStepProgress.pathwayId, id)));

  const { moduleScores, unlockedModules, completedStepIds } = computeUnlockState(pathway, progress);

  // Per-type score breakdown (only for steps where correct is known)
  const progressByStepId = new Map(progress.map(p => [p.stepId, p]));
  const typeBreakdown: Record<string, { correct: number; total: number }> = {};
  for (const mod of pathway.modules) {
    for (const step of mod.steps) {
      const prog = progressByStepId.get(step.id);
      if (!prog?.completed || prog.correct === null || prog.correct === undefined) continue;
      if (!typeBreakdown[step.type]) typeBreakdown[step.type] = { correct: 0, total: 0 };
      typeBreakdown[step.type].total++;
      if (prog.correct === true) typeBreakdown[step.type].correct++;
    }
  }

  res.json({
    completedSteps: completedStepIds,
    moduleScores,
    unlockedModules,
    typeBreakdown,
  });
});

// POST mark a step's progress (lesson completion or quiz answer)
// Server-side enforced: the step's module must currently be unlocked (i.e. every
// prior module's quiz score already meets its minQuizScore threshold), and steps
// within a module must be completed in order — a client cannot skip ahead or
// unlock content it hasn't earned by tampering with requests.
router.post("/pathways/:id/progress/:stepId", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const id = req.params.id as string;
  const stepId = req.params.stepId as string;
  const { correct } = req.body as { correct?: boolean };

  const pathway = await loadFullPathway(id);
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }

  // Same ownership rule as GET /pathways/:id — see comment there.
  if ((pathway.status === "ai-generated" || pathway.status === "pending") && pathway.userId !== userId) {
    res.status(404).json({ error: "Pathway not found" });
    return;
  }

  const mod = pathway.modules.find(m => m.steps.some(s => s.id === stepId));
  const step = mod?.steps.find(s => s.id === stepId);
  if (!mod || !step) { res.status(404).json({ error: "Step not found in this pathway" }); return; }

  const progress = await db.select().from(pathwayStepProgress)
    .where(and(eq(pathwayStepProgress.userId, userId), eq(pathwayStepProgress.pathwayId, id)));

  const { unlockedModules, completedStepIds } = computeUnlockState(pathway, progress);

  if (!unlockedModules.includes(mod.id)) {
    res.status(403).json({ error: "This module is locked — pass the previous module's quiz first" });
    return;
  }

  const stepIndexInModule = mod.steps.findIndex(s => s.id === stepId);
  const priorStepsInModule = mod.steps.slice(0, stepIndexInModule);
  const skippedAhead = priorStepsInModule.some(s => !completedStepIds.includes(s.id));
  if (skippedAhead) {
    res.status(403).json({ error: "Complete the previous steps in this module first" });
    return;
  }

  // Single atomic upsert keyed on (user, pathway, step) — replaces the old
  // check-then-write pattern, which raced two concurrent submissions for the
  // same step into either a duplicate-row insert or a lost update.
  await db.insert(pathwayStepProgress)
    .values({
      userId, pathwayId: id, moduleId: step.moduleId, stepId,
      completed: true, correct: correct ?? null, completedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [pathwayStepProgress.userId, pathwayStepProgress.pathwayId, pathwayStepProgress.stepId],
      set: {
        completed: true,
        correct: correct ?? sql`$
{

pathwayStepProgress.correct
}

`,
        completedAt: new Date(),
      },
    });

  await recordActivity(userId);

  res.json({ ok: true });
});

// POST /pathways/:id/share — generate (or return existing) share token for an ai-generated pathway
router.post("/pathways/:id/share", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = req.params.id as string;
  const [pathway] = await db.select().from(pathways).where(eq(pathways.id, id));
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }

  if (pathway.status !== "ai-generated") {
    res.status(403).json({ error: "Only AI-generated pathways can be shared" });
    return;
  }
  if (pathway.userId !== userId) {
    res.status(403).json({ error: "You can only share your own pathways" });
    return;
  }

  // Return the existing token if one was already issued.
  if (pathway.shareToken) {
    res.json({ shareToken: pathway.shareToken });
    return;
  }

  // Generate a cryptographically secure token and claim it atomically: the
  // UPDATE only succeeds while share_token is still NULL, so if two share
  // requests race, exactly one wins the write. The loser re-reads the
  // winner's token instead of both "current" tokens being valid simultaneously.
  const candidateToken = randomBytes(24).toString("base64url");
  const [claimed] = await db.update(pathways)
    .set({ shareToken: candidateToken })
    .where(and(eq(pathways.id, id), isNull(pathways.shareToken)))
    .returning({ shareToken: pathways.shareToken });

  let token = claimed?.shareToken;
  if (!token) {
    // Someone else claimed it first between our SELECT and UPDATE — read
    // back whichever token actually won.
    const [row] = await db.select({ shareToken: pathways.shareToken }).from(pathways).where(eq(pathways.id, id));
    token = row?.shareToken ?? candidateToken;
  }

  req.log.info({ pathwayId: id, userId }, "pathway share token issued");
  res.json({ shareToken: token });
});

// POST /pathways/:id/submit — send an AI-generated pathway for community review.
// Verified creators are trusted to publish immediately; everyone else enters the
// pending admin moderation queue.
router.post("/pathways/:id/submit", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = req.params.id as string;
  const [pathway] = await db.select().from(pathways).where(eq(pathways.id, id));
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }
  if (pathway.userId !== userId) {
    res.status(403).json({ error: "You can only submit your own pathways" });
    return;
  }
  if (pathway.status !== "ai-generated") {
    res.status(409).json({ error: "Only AI-generated pathways can be submitted for community review" });
    return;
  }

  const [owner] = await db.select({ verified: users.verified }).from(users).where(eq(users.id, userId));
  const autoApproved = owner?.verified === true;
  const nextStatus = autoApproved ? "community" : "pending";
  const [updatedPathway] = await db.update(pathways)
    .set({ status: nextStatus, shareToken: null })
    .where(eq(pathways.id, id))
    .returning();

  req.log.info({ pathwayId: id, userId, autoApproved }, "pathway submitted for community review");
  res.json({
    pathway: {
      ...updatedPathway,
      createdAt: updatedPathway.createdAt?.toISOString?.() ?? undefined,
    },
    autoApproved,
  });
});

// GET /pathways/shared/:token — public read-only access to a shared pathway
router.get("/pathways/shared/:token", async (req: Request, res: Response) => {
  await ensureSeeded();
  const token = req.params.token as string;
  const [row] = await db.select().from(pathways).where(eq(pathways.shareToken, token));
  if (!row) { res.status(404).json({ error: "Shared pathway not found" }); return; }
  if (row.status !== "ai-generated" && row.status !== "community") {
    res.status(404).json({ error: "Shared pathway not found" });
    return;
  }

  const pathway = await loadFullPathway(row.id);
  if (!pathway) { res.status(404).json({ error: "Shared pathway not found" }); return; }

  res.json({
    ...pathway,
    createdAt: pathway.createdAt?.toISOString?.() ?? undefined,
    modules: pathway.modules.map(m => ({
      ...m,
      steps: m.steps.map(s => ({
        ...s,
        // Same answer-key redaction as GET /pathways/:id — a public share
        // link must never leak med_math answers/worked calculations just
        // because the private detail route already strips them.
        metadata: s.type === "med_math" && s.metadata
          ? sanitizeMedMathMetadata(s.metadata)
          : s.metadata,
      })),
    })),
  });
});

// POST /pathways/shared/:token/save — clone a shared pathway into the current user's account
router.post("/pathways/shared/:token/save", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const token = req.params.token as string;
  const [row] = await db.select().from(pathways).where(eq(pathways.shareToken, token));
  if (!row) { res.status(404).json({ error: "Shared pathway not found" }); return; }

  // Visitor is the original owner (e.g. viewing their own share link) — nothing to clone.
  if (row.userId === userId) {
    res.json({ pathwayId: row.id, alreadyOwned: true });
    return;
  }

  const source = await loadFullPathway(row.id);
  if (!source) { res.status(404).json({ error: "Shared pathway not found" }); return; }

  const newId = `clone_$
{

Date.now().toString(36)
}

$
{

Math.random().toString(36).slice(2, 10)
}

`;
  const modules: PathwayModuleInput[] = source.modules.map((mod) => {
    const newModuleId = `$
{

newId
}

_$
{

mod.id
}

`;
    return {
      id: newModuleId,
      title: mod.title,
      minQuizScore: mod.minQuizScore,
      steps: mod.steps.map((step): PathwayStepInput => ({
        id: `$
{

newModuleId
}

_$
{

step.id
}

`,
        type: step.type as PathwayStepInput["type"],
        title: step.title,
        content: step.content,
        question: step.question,
        options: step.options,
        correct: step.correct,
        explanation: step.explanation,
        metadata: step.metadata as Record<string, unknown> | null,
      })),
    };
  });

  await insertPathway({
    id: newId,
    title: source.title,
    description: source.description,
    category: source.category,
    difficulty: source.difficulty,
    status: "ai-generated",
    userId,
    sourceFiles: source.sourceFiles,
    modules,
  });

  req.log.info({ sourcePathwayId: row.id, newPathwayId: newId, userId }, "shared pathway saved to account");
  res.json({ pathwayId: newId });
});

// DELETE /pathways/:id — only the owner can delete their own ai-generated pathway
router.delete("/pathways/:id", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = req.params.id as string;
  const [pathway] = await db.select().from(pathways).where(eq(pathways.id, id));
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }

  if (pathway.status !== "ai-generated") {
    res.status(403).json({ error: "Only AI-generated pathways can be deleted" });
    return;
  }
  if (pathway.userId !== userId) {
    res.status(403).json({ error: "You can only delete your own pathways" });
    return;
  }

  // Cascade: progress → steps → modules → pathway, all inside one transaction
  // so a mid-delete failure can't leave orphaned steps/modules or a
  // half-deleted pathway behind.
  await db.transaction(async (tx) => {
    const mods = await tx.select({ id: pathwayModules.id }).from(pathwayModules)
      .where(eq(pathwayModules.pathwayId, id));
    const moduleIds = mods.map(m => m.id);
    if (moduleIds.length > 0) {
      await tx.delete(pathwaySteps).where(inArray(pathwaySteps.moduleId, moduleIds));
    }
    await tx.delete(pathwayStepProgress).where(eq(pathwayStepProgress.pathwayId, id));
    await tx.delete(pathwayModules).where(eq(pathwayModules.pathwayId, id));
    await tx.delete(pathways).where(eq(pathways.id, id));
  });

  req.log.info({ pathwayId: id, userId }, "pathway deleted");
  res.json({ ok: true });
});

// ── Admin stone editor ────────────────────────────────────────────────────────
// Real server-side admin enforcement (isAdmin, shared with routes/admin.ts and
// routes/affiliates.ts) — these routes edit/delete ANY pathway's content, not
// just the caller's own, so being logged in is not sufficient. The client-side
// email allowlist in AdminPage only hides the UI; it is not a security boundary.

router.get("/admin/pathways-list", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (!await isAdmin(req)) { res.status(403).json({ error: "Forbidden" }); return; }
  const allPathways = await db.select().from(pathways);
  const allModules  = await db.select().from(pathwayModules);
  const allSteps    = await db.select().from(pathwaySteps);
  res.json({
    pathways: allPathways.map(p => ({
      ...p,
      modules: allModules
        .filter(m => m.pathwayId === p.id)
        .sort((a, b) => a.order - b.order)
        .map(m => ({
          ...m,
          steps: allSteps.filter(s => s.moduleId === m.id).sort((a, b) => a.order - b.order),
        })),
    })),
  });
});

router.post("/admin/pathways/:pathwayId/modules/:moduleId/stones", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (!await isAdmin(req)) { res.status(403).json({ error: "Forbidden" }); return; }
  const { moduleId } = req.params;
  const { type, title, content, question, options, correct, explanation, metadata } = req.body;
  if (!type || !title) { res.status(400).json({ error: "type and title are required" }); return; }

  const existing = await db.select({ order: pathwaySteps.order }).from(pathwaySteps)
    .where(eq(pathwaySteps.moduleId, moduleId as string));
  const nextOrder = existing.length > 0 ? Math.max(...existing.map(s => s.order)) + 1 : 0;

  const newStep = {
    id: `s_admin_$
{

Date.now().toString(36)
}

$
{

Math.random().toString(36).slice(2, 6)
}

`,
    moduleId: moduleId as string, type, title,
    content: content ?? null,
    question: question ?? null,
    options: options ?? null,
    correct: typeof correct === "number" ? correct : null,
    explanation: explanation ?? null,
    metadata: metadata ?? null,
    order: nextOrder,
  };
  await db.insert(pathwaySteps).values(newStep);
  res.json({ ok: true, step: newStep });
});

router.put("/admin/stones/:stepId", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (!await isAdmin(req)) { res.status(403).json({ error: "Forbidden" }); return; }
  const allowed = ["type","title","content","question","options","correct","explanation","metadata","order"] as const;
  const update: Record<string, unknown> = {};
  for (const k of allowed) { if (k in req.body) update[k] = req.body[k]; }
  await db.update(pathwaySteps).set(update as any).where(eq(pathwaySteps.id, req.params.stepId as string));
  res.json({ ok: true });
});

router.delete("/admin/stones/:stepId", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (!await isAdmin(req)) { res.status(403).json({ error: "Forbidden" }); return; }
  await db.delete(pathwaySteps).where(eq(pathwaySteps.id, req.params.stepId as string));
  res.json({ ok: true });
});

// ─── POST /pathways/:id/grade-med-math/:stepId ───────────────────────────────
// Server-side grading for med_math pathway stones.
// The problem data (including the correct answer) is read from the step's
// server-stored metadata — the client only supplies their numeric answer.
// This prevents a student from supplying a fabricated answer key.
router.post("/pathways/:id/grade-med-math/:stepId", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

  const pathwayId = req.params.id as string;
  const stepId = req.params.stepId as string;
  const { answerGiven } = req.body ?? {};

  if (answerGiven === undefined || answerGiven === null) {
    res.status(400).json({ error: "answerGiven is required" });
    return;
  }

  // Load the pathway and verify ownership (same rule as all pathway routes)
  const pathway = await loadFullPathway(pathwayId);
  if (!pathway) { res.status(404).json({ error: "Pathway not found" }); return; }
  if ((pathway.status === "ai-generated" || pathway.status === "pending") && pathway.userId !== userId) {
    res.status(404).json({ error: "Pathway not found" });
    return;
  }

  // Find the step from the already-loaded pathway (server-owned data, no extra DB round-trip).
  // This avoids relying on the compiled dist types for `pathwaySteps.metadata`.
  const allSteps = pathway.modules.flatMap(m => m.steps);
  const stepRow = allSteps.find(s => s.id === stepId);
  if (!stepRow) { res.status(404).json({ error: "Step not found" }); return; }
  if (stepRow.type !== "med_math") { res.status(400).json({ error: "Step is not a med_math stone" }); return; }

  const meta = (stepRow.metadata ?? null) as Record<string, unknown> | null;
  if (!meta || typeof meta.answer !== "number") {
    res.status(422).json({ error: "Step metadata does not contain a valid med_math problem" });
    return;
  }

  // Reconstruct a MedMathProblem from stored metadata (server-owned, never from client)
  const problem: MedMathProblem = {
    id: stepId,
    category: (meta.category as MedMathCategory) ?? "dosage_weight",
    difficulty: (meta.difficulty as 1 | 2 | 3) ?? 2,
    stem: String(meta.stem ?? ""),
    question: String(meta.question ?? ""),
    answerType: (meta.answerType as "numeric" | "multiple_choice") ?? "numeric",
    answer: meta.answer as number,
    unit: (meta.unit as string) ?? null,
    roundingRule: (meta.roundingRule as MedMathProblem["roundingRule"]) ?? "whole",
    tolerance: typeof meta.tolerance === "number" ? meta.tolerance : 1,
    options: (meta.options as MedMathProblem["options"]) ?? null,
    correctOption: (meta.correctOption as string) ?? null,
    steps: Array.isArray(meta.steps) ? (meta.steps as MedMathProblem["steps"]) : [],
    formula: String(meta.formula ?? ""),
    isSeed: false,
  };

  const gradeResult = verifyAnswer(problem, answerGiven);

  res.json({
    correct: gradeResult.correct,
    correctAnswer: gradeResult.correctAnswer,
    unit: gradeResult.unit,
    steps: problem.steps,
  });
});

export default router;
