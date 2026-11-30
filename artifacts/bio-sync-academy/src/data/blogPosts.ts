import { SUPPORT_EMAIL } from "../lib/contact";

export interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  readTime: string;
  date: string;
  dateISO: string;
  featured?: boolean;
  content: string;
}

export const BLOG_POSTS: BlogPost[] = [
  {
    id: "nclex-high-yield-2026",
    title: "10 High-Yield NCLEX Topics Every Nursing Student Must Know in 2026",
    excerpt: "From priority delegation to pharmacology, these ten topics appear on nearly every NCLEX exam and are responsible for the majority of student failures. Here's what you need to know.",
    category: "NCLEX Prep",
    readTime: "6 min read",
    date: "Jun 18, 2026",
    dateISO: "2026-06-18",
    featured: true,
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
  {
    id: "maia-pharmacology-faster",
    title: "How MAIA Helps You Learn Pharmacology 3x Faster",
    excerpt: "We analyzed 50,000 MAIA conversations to identify the most effective study strategies. The results might surprise you.",
    category: "Platform",
    readTime: "4 min read",
    date: "Jun 14, 2026",
    dateISO: "2026-06-14",
    featured: false,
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
  {
    id: "serotonin-syndrome-guide",
    title: "Understanding Serotonin Syndrome: A Nurse's Complete Guide",
    excerpt: "Serotonin syndrome is a drug-induced condition that every nurse needs to recognize quickly. This guide covers assessment, management, and patient education.",
    category: "Clinical",
    readTime: "8 min read",
    date: "Jun 10, 2026",
    dateISO: "2026-06-10",
    featured: false,
    content: `
## What Is Serotonin Syndrome?

Serotonin syndrome is a potentially life-threatening drug reaction that results from excess serotonin activity in the central and peripheral nervous systems. Unlike neuroleptic malignant syndrome (NMS), which develops slowly over days, serotonin syndrome typically manifests within hours of a medication change or overdose.

As a nurse, you are often the first to notice the early warning signs. Recognizing them quickly can prevent serious harm.

---

## The Classic Triad

Serotonin syndrome is characterized by three clusters of findings:

**1. Neuromuscular abnormalities**
- Tremor
- Myoclonus (muscle twitching)
- Hyperreflexia — especially in the lower extremities
- Clonus — rhythmic, involuntary muscle contractions at the ankle

**2. Autonomic instability**
- Hyperthermia (temperature can reach 41°C / 106°F in severe cases)
- Diaphoresis
- Tachycardia
- Hypertension or hypotension
- Diarrhea

**3. Altered mental status**
- Agitation and restlessness
- Confusion
- Hypervigilance

**NCLEX key**: The presence of *clonus* is the most specific finding for serotonin syndrome. If you see clonus plus agitation plus diaphoresis, think serotonin syndrome first.

---

## Common Drug Culprits

Serotonin syndrome occurs when serotonergic agents are combined — or when a single agent is taken at a high dose.

| Drug Class | Examples |
|---|---|
| SSRIs / SNRIs | Fluoxetine, sertraline, venlafaxine |
| Tricyclic antidepressants | Amitriptyline, imipramine |
| MAOIs | Phenelzine, selegiline, linezolid |
| Opioids | Tramadol, fentanyl, meperidine |
| Triptans | Sumatriptan |
| Mood stabilizers | Lithium |
| OTC / supplements | St. John's Wort, dextromethorphan |

**The most dangerous combination**: MAOI + SSRI. This is an absolute contraindication. A washout period of at least 14 days is required when switching.

---

## Nursing Assessment

When you suspect serotonin syndrome, act systematically:

- **Vital signs**: Temperature, HR, BP — document trends, not just snapshots
- **Neurological**: Assess reflexes (hyperreflexia?), observe for clonus, check orientation and agitation level
- **Skin**: Diaphoresis, flushing
- **GI**: Nausea, vomiting, diarrhea
- **Medication reconciliation**: Review all current medications, including OTC and herbal supplements — this is critical and often overlooked

---

## Management Priorities

**Mild cases** (no hyperthermia, manageable agitation):
- Discontinue the offending agent(s)
- Supportive care: IV fluids, benzos for agitation
- Monitor closely — symptoms often resolve within 24 hours

**Moderate to severe cases**:
- Discontinue all serotonergic agents immediately
- Cyproheptadine (serotonin antagonist) — typically 12 mg PO then 2 mg q2h
- Benzodiazepines for neuromuscular hyperactivity and agitation
- Active cooling for hyperthermia (cooling blankets, ice packs)
- IV fluids, cardiac monitoring
- ICU level care for severe cases

**Do NOT use** physical restraints — they worsen hyperthermia and rhabdomyolysis risk. Use chemical sedation instead.

---

## Patient and Family Education

Before discharge, ensure the patient and family understand:
- What caused the reaction and which medications to avoid
- The importance of informing all providers (including dentists) about their complete medication and supplement list
- That St. John's Wort and dextromethorphan (in many cough syrups) can trigger a recurrence
- Signs to return to the ED: fever, muscle rigidity, confusion, rapid heart rate

---

## How to Remember It for NCLEX

Use the mnemonic **HARMED**:
- **H** — Hyperthermia
- **A** — Agitation
- **R** — Reflexes increased (hyperreflexia, clonus)
- **M** — Muscle twitching (myoclonus)
- **E** — Eye findings (nystagmus in some cases)
- **D** — Diaphoresis

If you see a question with a patient on two serotonergic drugs presenting with any three of these — suspect serotonin syndrome, discontinue the offending agents, and support the patient.
    `,
  },
  {
    id: "christian-passed-nclex",
    title: "Community Spotlight: How Christian Passed NCLEX on the First Try",
    excerpt: "\"I was terrified going in. Three weeks with MAIA and the Bio-Sync question bank changed everything.\" Read Christian's full story.",
    category: "Student Stories",
    readTime: "3 min read",
    date: "Jun 5, 2026",
    dateISO: "2026-06-05",
    featured: false,
    content: `
## "I Almost Didn't Sit for the Exam"

Christian Lewis graduated from nursing school in April 2026 with a 3.4 GPA — solid, but not the student who aced every exam. Like many new graduates, he'd been putting off scheduling his NCLEX. The more he studied, the more overwhelmed he felt.

"I was using every resource out there — Uworld, Saunders, YouTube. I had notes everywhere. But I still felt like I didn't actually *understand* anything. I just had facts."

It was a classmate who suggested he try Bio-Sync Academy's MAIA tutor.

---

## The First Session Changed Everything

Christian's first MAIA session lasted two hours. He started by uploading a set of pharmacology notes and asking MAIA to quiz him.

"It didn't just give me questions. After each wrong answer, it explained *why* I was wrong — not just the right answer, but what the NCLEX was actually testing with that question. That was different from anything else I'd used."

Over three weeks, Christian developed a daily routine:
- 30–45 NCLEX questions in the morning using the Bio-Sync question bank
- After each session, pasting his five hardest questions into MAIA for a breakdown
- One MAIA "deep dive" per night on a category he'd struggled with that day

"The daily MAIA limit on the free plan was actually helpful at first because it forced me to use the time really intentionally. I upgraded to Pro after week one because I wanted more sessions."

---

## The Exam

Christian sat for NCLEX on May 30, 2026. The exam stopped at 85 questions.

"When it ended that early, I genuinely didn't know if that was good or bad. I'd heard both. I drove home not knowing."

He passed. He found out through the Quick Results service 48 hours later.

"I actually cried. Not out of relief — out of shock. I really didn't think I was ready, even after three weeks of solid prep. But when I was sitting in that chair, I kept thinking about what MAIA had told me: *'trust the reasoning process, not your gut on answer choice wording.'* That stuck with me."

---

## What Christian Would Tell Other Students

We asked Christian what advice he'd give to students preparing for the NCLEX:

"Stop trying to memorize everything. There's too much. Focus on *reasoning* — why does this drug cause this effect, why does this patient need this intervention. Once you understand the why, the questions make sense even when you've never seen that specific drug or condition before."

"And use MAIA like a study partner, not a search engine. Ask it to explain, to quiz you, to tell you why you're wrong. That conversation format is so much better than reading another Saunders chapter."

---

*Christian is now working as a new graduate RN in a medical-surgical unit. He plans to pursue his BSN-to-MSN while working.*

*Share your NCLEX success story with us at ${SUPPORT_EMAIL}. We feature a new student spotlight every month.*
    `,
  },
  {
    id: "ai-pathways-live",
    title: "New Feature: AI-Powered Study Pathways Are Now Live",
    excerpt: "Upload your textbook, choose your exam date, and MAIA builds a complete study plan with lessons, quizzes, and checkpoints. Here's how to use it.",
    category: "Platform",
    readTime: "3 min read",
    date: "May 28, 2026",
    dateISO: "2026-05-28",
    featured: false,
    content: `
## From Upload to Study Plan in Under Two Minutes

We've been building toward this since day one: a study pathway generator that doesn't just give you generic content, but creates a plan from *your* materials, tailored to *your* exam date.

As of today, AI-Powered Study Pathways are live for all Pro, Pro Plus, and Max subscribers.

---

## How It Works

**Step 1: Upload your source material**

Go to the Document Library and upload a PDF or slide deck — your nursing textbook chapter, clinical rotation notes, or any document you want to study from. Supported formats: PDF, DOCX, PPTX.

**Step 2: MAIA extracts and structures the content**

Within 60–90 seconds, MAIA reads your document and identifies the key concepts, learning objectives, and clinical pearls. You'll see a preview of the extracted structure before anything is generated.

**Step 3: A complete pathway is created**

MAIA builds:
- A series of lessons (5–12 depending on content length), each with explanatory text grounded in your document
- A quiz for each lesson with NCLEX-style questions drawn from the source material
- A final checkpoint assessment covering the full pathway

Everything is stored in your Study Pathways tab. You can start immediately or schedule it for later.

---

## Tier Limits

| Plan | Pathway Generations / Month | Document Slots |
|---|---|---|
| Pro | 5 | 20 |
| Pro Plus | 20 | 100 |
| Max | 50 | Unlimited |

Free-tier users can preview the feature with a single pathway generation per month and 3 document slots.

---

## Tips for Best Results

- **Focused documents generate better pathways.** A single textbook chapter works better than an entire 400-page textbook. MAIA will still process large files, but content will be sampled rather than fully covered.
- **Use clinical guidelines and care plans.** These tend to have clear structure that MAIA can convert directly into lesson objectives.
- **Combine pathways with MAIA Study Mode.** After completing a generated lesson, switch to MAIA Study Mode with the pathway selected — MAIA will only use your document as the knowledge source when answering questions, which keeps everything grounded in your curriculum.

---

## What's Coming Next

We're working on collaborative pathways — the ability to share a generated pathway with your cohort or study group, with a shared progress view. That feature is expected in Q3 2026.

Have feedback on the pathway generator? Use the feedback button inside any generated pathway or reach out at ${SUPPORT_EMAIL}.
    `,
  },
  {
    id: "fluid-electrolytes-visual",
    title: "Fluid & Electrolytes Made Simple: A Visual Approach",
    excerpt: "Nurses consistently rank fluid and electrolyte management as one of the hardest concepts to master. We break it down with a visual framework that actually sticks.",
    category: "Clinical",
    readTime: "7 min read",
    date: "May 22, 2026",
    dateISO: "2026-05-22",
    featured: false,
    content: `
## Why Fluid & Electrolytes Is So Hard

Fluid and electrolyte (F&E) questions consistently rank among the most difficult on the NCLEX — not because the concepts are impossibly complex, but because they involve multiple overlapping systems at once: kidneys, hormones, cardiac function, neurology.

The trick isn't to memorize every lab value. It's to understand the *patterns*. When you see a pattern, you can reason through any F&E scenario even if you've never seen that exact presentation before.

This guide gives you the framework.

---

## The Big Four: Sodium, Potassium, Calcium, Magnesium

### Sodium (Na+) — The Osmolarity Driver

Normal: 135–145 mEq/L

Sodium controls *where water goes*. Follow the sodium, and you'll understand fluid shifts.

**Hyponatremia** (Na+ < 135):
- Water moves INTO cells → cerebral edema → neuro symptoms
- Signs: headache, confusion, seizures, nausea
- Causes: SIADH, excessive water intake, heart failure, cirrhosis
- Nursing priority: fluid restriction; hypertonic saline (3%) only for severe/symptomatic; correct *slowly* (risk of osmotic demyelination if corrected too fast)

**Hypernatremia** (Na+ > 145):
- Water moves OUT of cells → cellular dehydration → neuro symptoms
- Signs: thirst (first sign), dry mucous membranes, agitation, confusion
- Causes: diabetes insipidus, excessive sodium intake, inadequate water intake
- Nursing priority: free water replacement, correct slowly

**NCLEX tip**: Sodium symptoms are always neurological. When you see neuro findings in an F&E question, check sodium first.

---

### Potassium (K+) — The Cardiac Conductor

Normal: 3.5–5.0 mEq/L

Potassium is the intracellular cation that drives cardiac and neuromuscular function. Small changes have big consequences.

**Hypokalemia** (K+ < 3.5):
- Signs: muscle weakness, cramps, constipation, U waves on ECG (appear after T wave), dysrhythmias
- Causes: diuretics (loop and thiazide), vomiting, NG suction, diarrhea
- Treatment: oral or IV potassium; IV K+ must be diluted, never pushed (fatal)
- Always monitor urine output before replacing K+ — adequate UO confirms kidney function

**Hyperkalemia** (K+ > 5.0):
- Signs: muscle weakness (same as hypo!), peaked T waves, widened QRS, dysrhythmias, cardiac arrest
- Causes: renal failure, ACE inhibitors/ARBs, potassium-sparing diuretics, acidosis
- Treatment: calcium gluconate (stabilizes cardiac membrane — first!), insulin + glucose (shifts K+ into cells), sodium bicarbonate, kayexalate, dialysis for severe cases

**NCLEX tip**: Both hypo and hyperkalemia cause muscle weakness. Differentiate by ECG findings — U waves = hypo, peaked T waves = hyper.

---

### Calcium (Ca2+) — The Neuromuscular Stabilizer

Normal: 8.5–10.5 mg/dL (or 4.5–5.5 mEq/L ionized)

Calcium stabilizes nerve membranes. When calcium drops, nerves become irritable.

**Hypocalcemia** (Ca2+ < 8.5):
- Signs: Chvostek's sign (facial twitch when tapping CN VII), Trousseau's sign (carpal spasm when BP cuff inflated), muscle cramps, tetany, seizures, laryngospasm
- Causes: hypoparathyroidism, vitamin D deficiency, massive blood transfusions (citrate binds Ca2+)
- Treatment: oral calcium supplements for mild; IV calcium gluconate for severe/symptomatic

**Hypercalcemia** (Ca2+ > 10.5):
- Signs: "Bones, Stones, Groans, Psychic Moans" — bone pain, kidney stones, constipation, confusion/depression
- Causes: hyperparathyroidism, malignancy, prolonged immobility
- Treatment: aggressive IV hydration (dilutes and promotes urinary excretion), loop diuretics, bisphosphonates

---

### Magnesium (Mg2+) — The Neuromuscular Modulator

Normal: 1.5–2.5 mEq/L

Often overlooked but heavily tested, especially in OB.

**Hypomagnesemia** (Mg2+ < 1.5):
- Signs: hyperreflexia, muscle cramps, tremors, dysrhythmias
- Causes: malnutrition, chronic alcohol use, diarrhea, loop diuretics
- Treatment: IV or oral magnesium sulfate

**Hypermagnesemia** (Mg2+ > 2.5):
- Signs: loss of deep tendon reflexes (DTRs) — first sign, respiratory depression, cardiac arrest
- Causes: renal failure, excessive magnesium administration (OB setting)
- Treatment: calcium gluconate (antidote), stop magnesium infusion, dialysis if severe

**NCLEX OB connection**: Magnesium sulfate is used to treat eclampsia and preterm labor. Monitor DTRs every hour — absent DTRs mean toxicity. Calcium gluconate must be at the bedside.

---

## A Decision Framework for Any F&E Question

When you see a fluid and electrolyte question, work through this:

1. **What is the electrolyte level?** High, low, or normal?
2. **What are the symptoms?** Neuro (sodium), cardiac (potassium, magnesium), neuromuscular (calcium)?
3. **What's the cause?** Identify the mechanism — renal, GI, hormonal, iatrogenic?
4. **What's the priority action?** Safety first (cardiac monitoring, seizure precautions), then correction

This framework works for any electrolyte on any NCLEX question.

---

## Practice Makes Pattern Recognition

The fastest way to master F&E is repeated exposure to questions, not more reading. After each question you miss, map the scenario to the framework above:
- Which electrolyte?
- Which direction (high or low)?
- Which body system was affected?
- What was the priority nursing action?

After 30–40 F&E questions with this approach, the patterns become automatic. Use the Bio-Sync NCLEX bank, filter by "Fluid & Electrolytes," and drill until it clicks.
    `,
  },
];

export const BLOG_POSTS_MAP: Record<string, BlogPost> = Object.fromEntries(
  BLOG_POSTS.map((p) => [p.id, p])
);
