import { Link } from "react-router-dom";
import { BookOpen, Brain, FlaskConical, CheckCircle2, ChevronRight, Zap, Star, ArrowRight } from "lucide-react";
import PageMeta from "../components/PageMeta";

const DRUG_CLASSES = [
  { suffix: "-olol", cls: "Beta-blockers", example: "Metoprolol, atenolol", key: "Hold if HR < 60 bpm; never stop abruptly" },
  { suffix: "-pril", cls: "ACE inhibitors", example: "Lisinopril, enalapril", key: "Dry cough; angioedema; hyperkalemia; contraindicated in pregnancy" },
  { suffix: "-sartan", cls: "ARBs", example: "Losartan, valsartan", key: "No cough; same hyperkalemia / pregnancy warnings as ACE inhibitors" },
  { suffix: "-statin", cls: "HMG-CoA reductase inhibitors", example: "Atorvastatin, simvastatin", key: "Monitor LFTs; myopathy risk; avoid in pregnancy" },
  { suffix: "-dipine", cls: "Calcium channel blockers", example: "Amlodipine, nifedipine", key: "Peripheral edema; avoid grapefruit; monitor BP" },
  { suffix: "-pam / -lam", cls: "Benzodiazepines", example: "Lorazepam, alprazolam", key: "Fall risk; never stop abruptly; antidote flumazenil" },
  { suffix: "-mycin / -cillin", cls: "Antibiotics", example: "Azithromycin, amoxicillin", key: "Assess allergies first; cultures before first dose" },
  { suffix: "-azole", cls: "Antifungals", example: "Fluconazole, voriconazole", key: "Monitor LFTs; drug interactions via CYP450" },
  { suffix: "-mab", cls: "Monoclonal antibodies", example: "Rituximab, trastuzumab", key: "Infusion reactions; pre-medicate; monitor vitals" },
  { suffix: "-tide / -tropin", cls: "Hormones / peptides", example: "Desmopressin, somatropin", key: "Route-specific considerations; monitor response labs" },
];

const FEATURES = [
  {
    icon: BookOpen,
    title: "NCLEX Question Bank",
    desc: "270+ adaptive pharmacology and clinical questions with detailed rationale. Filter by drug class and drill the exact content you're missing.",
    cta: "Practice free →",
    href: "/pharmacology-questions",
    color: "text-[#D1A84B]",
    border: "border-[#D1A84B]/25",
    bg: "bg-[#D1A84B]/10",
  },
  {
    icon: Brain,
    title: "MAIA AI Tutor",
    desc: "Ask MAIA to explain any drug mechanism, quiz you on a drug class, or walk through why you got an NCLEX question wrong. Available 24/7.",
    cta: "Ask MAIA →",
    href: "/maia",
    color: "text-purple-400",
    border: "border-purple-500/25",
    bg: "bg-purple-500/10",
  },
  {
    icon: FlaskConical,
    title: "Drug Cards Library",
    desc: "Full nursing drug profiles for every major class — mechanism, dosing, contraindications, side effects, and patient teaching — organized for NCLEX.",
    cta: "Browse drug cards →",
    href: "/drugs",
    color: "text-green-400",
    border: "border-green-500/25",
    bg: "bg-green-500/10",
  },
  {
    icon: Zap,
    title: "Pharmacology Pathway",
    desc: "Duolingo-style cardiovascular pharmacology course with lessons, quizzes, and spaced-repetition review built on the same content the NCLEX tests.",
    cta: "Start the pathway →",
    href: "/pathways",
    color: "text-blue-400",
    border: "border-blue-500/25",
    bg: "bg-blue-500/10",
  },
];

const TIPS = [
  {
    num: "01",
    heading: "Learn drug classes, not individual drugs",
    body: "The NCLEX never asks you to memorize 500 drugs. It tests whether you can apply class-level rules to any drug in that class. Master the suffix, know the class rules, answer the question — even for drugs you have never seen.",
  },
  {
    num: "02",
    heading: "Know every 'hold' rule cold",
    body: "Before administering any drug, the NCLEX expects you to verify a pre-administration parameter. Beta-blockers: HR < 60. Antihypertensives: systolic < 90. Digoxin: HR < 60 plus apical pulse for one full minute. Missing the hold rule is an automatic wrong answer.",
  },
  {
    num: "03",
    heading: "Memorize antidotes — all of them",
    body: "Every high-alert drug has a reversal agent. Opioids → naloxone. Warfarin → vitamin K. Heparin → protamine sulfate. Benzodiazepines → flumazenil. Magnesium toxicity → calcium gluconate. Digoxin → Digibind. These appear on every NCLEX.",
  },
  {
    num: "04",
    heading: "Practice questions by drug class",
    body: "Reading pharmacology content is necessary but insufficient. The NCLEX tests application in clinical scenarios. For every drug class you study, immediately run 15–20 questions on that class before moving on. Recognition without application does not pass the NCLEX.",
  },
  {
    num: "05",
    heading: "Use mechanism to answer unfamiliar questions",
    body: "When you see a drug you don't recognize, identify the class from the suffix. Then apply the mechanism: what does this drug do, what systems does it affect, and what would go wrong if it worked too well? That chain of reasoning covers 80% of NCLEX pharmacology questions.",
  },
  {
    num: "06",
    heading: "Flag high-alert medications immediately",
    body: "Five drug categories carry heightened patient safety risk: anticoagulants, insulin, opioids, concentrated electrolytes, and chemotherapy. Know monitoring parameters, antidotes, and the 'never do' rules for each before your exam date.",
  },
];

const FAQS = [
  {
    q: "How much pharmacology is on the NCLEX?",
    a: "The NCLEX-RN includes pharmacology and parenteral therapies as one of the major sub-categories of Physiological Integrity, which accounts for the largest portion of the exam (38–62% of questions). Pharmacology questions are embedded throughout — in cardiac, maternal-child, mental health, and pediatric questions as well as standalone drug questions. Most test-takers encounter 40–80 pharmacology-adjacent questions per exam.",
  },
  {
    q: "What are the most important drug classes to study for NCLEX?",
    a: "Focus on: beta-blockers, ACE inhibitors and ARBs, diuretics (loop, thiazide, potassium-sparing), anticoagulants (heparin and warfarin), insulin (all types with onset/peak/duration), antipsychotics (including EPS and NMS), antidepressants (SSRIs, MAOIs, lithium), OB medications (magnesium sulfate, oxytocin, terbutaline), and antibiotics. These classes account for the majority of pharmacology questions on the NCLEX-RN.",
  },
  {
    q: "What is the best way to study pharmacology for the NCLEX?",
    a: "The most effective approach: (1) Study by drug class using suffixes as anchors. (2) Learn the mechanism — understanding why a drug does what it does makes side effects and contraindications predictable. (3) Practice questions immediately after each class — do not read an entire textbook chapter before practicing. (4) Review every missed question at the mechanism level, not just the factual level. (5) Use spaced repetition to review high-yield classes weekly leading up to your exam date.",
  },
  {
    q: "How do I remember drug side effects for the NCLEX?",
    a: "Connect side effects to mechanism rather than memorizing lists. Example: ACE inhibitors accumulate bradykinin → bradykinin causes dry cough and angioedema. Knowing the mechanism means you can reason to the side effect on exam day instead of trying to recall it from a list. For high-alert drugs (digoxin, lithium, warfarin), memorize the toxicity signs and antidotes directly — these appear on the NCLEX so frequently that they must be automatic.",
  },
  {
    q: "How many pharmacology questions should I practice before my NCLEX?",
    a: "A minimum of 500 pharmacology-focused questions is a reasonable target for nursing students who are struggling with pharmacology. Students with strong pharmacology foundations should still complete 200–300 targeted questions in the 2–4 weeks before their exam date. The goal is not just to practice — it is to identify and remediate the specific drug classes where your accuracy is lowest.",
  },
];

export default function NclexPharmacologyStudyPage() {
  return (
    <div className="w-full">
      <PageMeta
        title="NCLEX Pharmacology Study Guide — Bio-Sync Academy"
        description="Master NCLEX pharmacology with drug class frameworks, high-yield tips, AI-powered practice questions, and MAIA tutoring. Free question bank and drug cards for nursing students."
        path="/nclex-pharmacology-study"
      />

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-b from-[#0D1422] to-[#070B14] border-b border-[#1B2331]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 text-center">
          <div className="inline-flex items-center gap-2 bg-[#D1A84B]/10 border border-[#D1A84B]/25 rounded-full px-4 py-1.5 text-[#D1A84B] text-xs font-medium mb-6">
            <Star className="w-3.5 h-3.5" /> Free NCLEX Question Bank Included
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight mb-6">
            NCLEX Pharmacology<br className="hidden sm:block" /> Study Guide
          </h1>

          <p className="text-lg sm:text-xl text-[#8A9BB0] leading-relaxed max-w-2xl mx-auto mb-10">
            Pharmacology accounts for up to 18% of the NCLEX-RN — and is the top cause of student failure. This guide covers the drug class framework, high-yield NCLEX pharmacology tips, and the Bio-Sync tools that accelerate your nursing pharmacology review.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/nclex"
              className="inline-flex items-center justify-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-semibold text-sm transition-colors"
            >
              Start Practicing Free <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex items-center justify-center gap-2 border border-[#1B2331] hover:border-[#8A9BB0]/40 text-[#8A9BB0] hover:text-white px-8 py-3 rounded-full font-semibold text-sm transition-colors"
            >
              View Plans
            </Link>
          </div>

          {/* Stats */}
          <div className="mt-12 grid grid-cols-3 gap-4 max-w-xl mx-auto">
            <Link
              to="/pharmacology-questions"
              className="bg-[#0D1422] border border-[#1B2331] rounded-xl py-4 px-2 hover:border-[#D1A84B]/50 hover:bg-[#D1A84B]/5 transition-colors cursor-pointer block"
            >
              <div className="text-2xl font-bold text-[#D1A84B]">270+</div>
              <div className="text-xs text-[#8A9BB0] mt-1">Practice questions</div>
            </Link>
            {[
              { val: "22+", label: "Drug classes covered" },
              { val: "24/7", label: "MAIA AI tutoring" },
            ].map((s) => (
              <div key={s.label} className="bg-[#0D1422] border border-[#1B2331] rounded-xl py-4 px-2">
                <div className="text-2xl font-bold text-[#D1A84B]">{s.val}</div>
                <div className="text-xs text-[#8A9BB0] mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-20">

        {/* ── Why pharmacology is the #1 challenge ──────────────── */}
        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4">
            Why Pharmacology Is the #1 NCLEX Challenge
          </h2>
          <div className="text-[#8A9BB0] leading-relaxed space-y-4 max-w-3xl">
            <p>
              Pharmacology and parenteral therapies are embedded across every NCLEX content category — cardiac, maternal-child, mental health, pediatrics, and medical-surgical. A CHF question is a pharmacology question. A postpartum complication question is a pharmacology question. An electrolyte imbalance question is often a pharmacology question.
            </p>
            <p>
              Most students fail pharmacology questions not because they didn't study drugs — but because they studied the wrong way. Memorizing side-effect lists without understanding mechanism means the information evaporates under exam pressure. The nurses who pass study drug <em>classes</em> and drug <em>mechanisms</em>, not drug names.
            </p>
            <p>
              This guide gives you the framework. The{" "}
              <Link to="/nclex" className="text-[#D1A84B] hover:underline font-medium">Bio-Sync question bank</Link>{" "}
              and{" "}
              <Link to="/maia" className="text-[#D1A84B] hover:underline font-medium">MAIA AI tutor</Link>{" "}
              give you the practice that cements it.
            </p>
          </div>
        </section>

        {/* ── Drug class framework ───────────────────────────────── */}
        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
            The Drug Class Framework — Learn Suffixes, Not Drug Names
          </h2>
          <p className="text-[#8A9BB0] mb-6 max-w-3xl">
            The most efficient NCLEX pharmacology study strategy: master the drug suffix, apply class-level rules to any drug you encounter — including ones you have never seen. The table below covers the 10 highest-yield suffix groups on the NCLEX-RN.
          </p>

          <div className="overflow-x-auto rounded-xl border border-[#1B2331]">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#0D1422] border-b border-[#1B2331]">
                  <th className="text-left text-[#D1A84B] font-semibold px-4 py-3">Suffix</th>
                  <th className="text-left text-white font-semibold px-4 py-3">Drug Class</th>
                  <th className="text-left text-[#8A9BB0] font-medium px-4 py-3 hidden sm:table-cell">Examples</th>
                  <th className="text-left text-[#8A9BB0] font-medium px-4 py-3">Key NCLEX Nursing Point</th>
                </tr>
              </thead>
              <tbody>
                {DRUG_CLASSES.map((row, i) => (
                  <tr key={row.suffix} className={`border-b border-[#1B2331] ${i % 2 === 0 ? "bg-[#070B14]" : "bg-[#0D1422]"}`}>
                    <td className="px-4 py-3 font-mono text-[#D1A84B] font-semibold whitespace-nowrap">{row.suffix}</td>
                    <td className="px-4 py-3 text-white font-medium">{row.cls}</td>
                    <td className="px-4 py-3 text-[#8A9BB0] hidden sm:table-cell">{row.example}</td>
                    <td className="px-4 py-3 text-[#8A9BB0]">{row.key}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[#8A9BB0] text-sm mt-4">
            Need the full drug profile for any of these classes?{" "}
            <Link to="/drugs" className="text-[#D1A84B] hover:underline font-medium">
              Browse the Drug Cards library →
            </Link>
          </p>
        </section>

        {/* ── How to study pharmacology for NCLEX ───────────────── */}
        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
            How to Study Pharmacology for NCLEX — 5-Step Framework
          </h2>
          <p className="text-[#8A9BB0] mb-8 max-w-3xl">
            This is the evidence-based sequence used by nursing students who improve pharmacology scores fastest. It applies whether you have 8 weeks or 8 days before your exam.
          </p>

          <ol className="space-y-5">
            {[
              {
                step: "Step 1",
                title: "Start with the highest-yield classes",
                body: "Begin with beta-blockers, ACE inhibitors, diuretics, anticoagulants, and insulin — these five groups alone account for a disproportionate share of NCLEX pharmacology questions. Do not start with exotic drug classes.",
              },
              {
                step: "Step 2",
                title: "Learn the mechanism first — then the side effects",
                body: "For each class, understand what the drug does at the receptor level. Then derive the side effects from the mechanism. Beta-1 blockade → slowed SA node → bradycardia. ACE inhibition → bradykinin accumulation → dry cough and angioedema. You can reconstruct the whole profile from one mechanism.",
              },
              {
                step: "Step 3",
                title: "Practice questions immediately — class by class",
                body: (
                  <>
                    After studying each class, run 15–20 questions on that class before moving on. The{" "}
                    <Link to="/nclex" className="text-[#D1A84B] hover:underline font-medium">Bio-Sync NCLEX question bank</Link>{" "}
                    lets you filter by category so every session is targeted.
                  </>
                ),
              },
              {
                step: "Step 4",
                title: "Review every wrong answer at the mechanism level",
                body: (
                  <>
                    After each practice session, open{" "}
                    <Link to="/maia" className="text-[#D1A84B] hover:underline font-medium">MAIA</Link>{" "}
                    and paste in any question you got wrong. Ask: "Explain why [my answer] was wrong and why [correct answer] is right for this drug class." That single conversation cements the reasoning better than re-reading a chapter.
                  </>
                ),
              },
              {
                step: "Step 5",
                title: "Spaced repetition — revisit weekly",
                body: (
                  <>
                    Pharmacology retention fades faster than other content because it is detail-heavy. Use the{" "}
                    <Link to="/pathways" className="text-[#D1A84B] hover:underline font-medium">Cardiovascular Pharmacology pathway</Link>{" "}
                    on Bio-Sync for structured spaced repetition, or schedule weekly cumulative reviews of all classes you have covered.
                  </>
                ),
              },
            ].map((item, i) => (
              <li key={i} className="flex gap-4 bg-[#0D1422] border border-[#1B2331] rounded-xl p-5">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-[#D1A84B]/15 border border-[#D1A84B]/30 flex items-center justify-center text-[#D1A84B] font-bold text-xs">
                  {i + 1}
                </div>
                <div>
                  <div className="text-xs text-[#D1A84B] font-medium mb-0.5">{item.step}</div>
                  <div className="text-white font-semibold mb-1">{item.title}</div>
                  <div className="text-[#8A9BB0] text-sm leading-relaxed">{item.body}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── High-yield NCLEX pharmacology tips ────────────────── */}
        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
            6 High-Yield NCLEX Pharmacology Tips
          </h2>
          <p className="text-[#8A9BB0] mb-8 max-w-3xl">
            These tips address the most common pharmacology failure patterns identified across thousands of NCLEX attempts. Apply them to every drug class you study.
          </p>

          <div className="grid sm:grid-cols-2 gap-4">
            {TIPS.map((tip) => (
              <div key={tip.num} className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-5 flex gap-4">
                <div className="flex-shrink-0 text-2xl font-bold text-[#D1A84B]/30 leading-none font-mono">{tip.num}</div>
                <div>
                  <div className="text-white font-semibold mb-1.5">{tip.heading}</div>
                  <div className="text-[#8A9BB0] text-sm leading-relaxed">{tip.body}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 text-center">
            <Link
              to="/blog/nclex-pharmacology-tips"
              className="inline-flex items-center gap-2 text-[#D1A84B] hover:underline text-sm font-medium"
            >
              Read the full Top 20 NCLEX Pharmacology Tips guide <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* ── Platform features ─────────────────────────────────── */}
        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">
            Bio-Sync Academy Pharmacology Study Tools
          </h2>
          <p className="text-[#8A9BB0] mb-8 max-w-3xl">
            Every feature on Bio-Sync is built around the specific learning challenges nursing students face with pharmacology — application under pressure, retention over time, and connecting mechanism to clinical judgment.
          </p>

          <div className="grid sm:grid-cols-2 gap-5">
            {FEATURES.map((f) => (
              <div key={f.title} className={`bg-[#0D1422] border ${f.border} rounded-xl p-6 flex flex-col gap-3`}>
                <div className={`w-10 h-10 rounded-xl ${f.bg} flex items-center justify-center`}>
                  <f.icon className={`w-5 h-5 ${f.color}`} />
                </div>
                <div className="text-white font-bold text-lg">{f.title}</div>
                <div className="text-[#8A9BB0] text-sm leading-relaxed flex-1">{f.desc}</div>
                <Link
                  to={f.href}
                  className={`inline-flex items-center gap-1.5 ${f.color} text-sm font-medium hover:underline`}
                >
                  {f.cta} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* ── High-alert medications callout ────────────────────── */}
        <section className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8">
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-4">
            High-Alert Medications — Know These Before Your Exam
          </h2>
          <p className="text-[#8A9BB0] mb-6 text-sm leading-relaxed max-w-2xl">
            The Joint Commission defines high-alert medications as drugs that carry disproportionate patient harm risk when used in error. The NCLEX tests all five heavily. Know these antidotes and monitoring parameters cold.
          </p>
          <div className="space-y-3">
            {[
              { drug: "Anticoagulants (heparin, warfarin)", monitor: "PTT for heparin · INR for warfarin", antidote: "Protamine sulfate · Vitamin K" },
              { drug: "Insulin (all types)", monitor: "Blood glucose · Onset/peak/duration by type", antidote: "Dextrose 50% IV · Glucagon IM" },
              { drug: "Opioids (morphine, hydromorphone)", monitor: "RR before every dose — hold if < 12", antidote: "Naloxone (Narcan)" },
              { drug: "Concentrated electrolytes (IV KCl)", monitor: "Never give undiluted IV potassium", antidote: "Cardiac monitoring · Calcium gluconate for hyperK" },
              { drug: "Chemotherapy agents", monitor: "CBC nadir 7–14 days post-dose · PPE required", antidote: "Class-specific (e.g. leucovorin for methotrexate)" },
            ].map((row) => (
              <div key={row.drug} className="flex flex-col sm:flex-row gap-2 sm:gap-4 bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-3">
                <div className="text-white font-medium text-sm min-w-[220px]">{row.drug}</div>
                <div className="flex flex-col gap-1 text-xs text-[#8A9BB0]">
                  <span><span className="text-[#8A9BB0]/60">Monitor: </span>{row.monitor}</span>
                  <span><span className="text-[#D1A84B]/70">Antidote: </span>{row.antidote}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6">
            <Link
              to="/drugs"
              className="inline-flex items-center gap-2 text-[#D1A84B] hover:underline text-sm font-medium"
            >
              Browse full drug profiles in the Drug Cards library <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────── */}
        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8">
            Frequently Asked Questions
          </h2>
          <div className="space-y-5">
            {FAQS.map((faq) => (
              <div key={faq.q} className="bg-[#0D1422] border border-[#1B2331] rounded-xl p-6">
                <h3 className="text-white font-semibold mb-2">{faq.q}</h3>
                <p className="text-[#8A9BB0] text-sm leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Related articles ──────────────────────────────────── */}
        <section>
          <h2 className="text-xl font-bold text-white mb-4">Related Pharmacology Guides</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              { title: "Top 20 NCLEX Pharmacology Tips", href: "/blog/nclex-pharmacology-tips", tag: "NCLEX Prep" },
              { title: "Beta Blocker Nursing Considerations", href: "/blog/beta-blocker-nursing-guide", tag: "Clinical" },
              { title: "ACE Inhibitor Nursing Guide", href: "/blog/ace-inhibitor-nursing", tag: "Clinical" },
            ].map((a) => (
              <Link
                key={a.href}
                to={a.href}
                className="group bg-[#0D1422] border border-[#1B2331] hover:border-[#D1A84B]/30 rounded-xl p-4 transition-colors"
              >
                <div className="text-xs text-[#D1A84B] font-medium mb-2">{a.tag}</div>
                <div className="text-white text-sm font-semibold group-hover:text-[#D1A84B] transition-colors leading-snug">
                  {a.title}
                </div>
                <div className="flex items-center gap-1 text-[#8A9BB0] text-xs mt-3">
                  Read guide <ChevronRight className="w-3 h-3" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────── */}
        <section className="bg-gradient-to-r from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/25 rounded-2xl p-8 sm:p-10 text-center">
          <div className="flex justify-center mb-4">
            <CheckCircle2 className="w-10 h-10 text-[#D1A84B]" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
            Ready to Start Your NCLEX Pharmacology Review?
          </h2>
          <p className="text-[#8A9BB0] max-w-xl mx-auto mb-8 leading-relaxed">
            The question bank is free — no account required. Start drilling pharmacology questions now, then upgrade to unlock MAIA, drug cards, and personalized study pathways.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/nclex"
              className="inline-flex items-center justify-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-semibold text-sm transition-colors"
            >
              Start Free Question Bank <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex items-center justify-center gap-2 border border-[#D1A84B]/40 hover:border-[#D1A84B] text-[#D1A84B] px-8 py-3 rounded-full font-semibold text-sm transition-colors"
            >
              Compare Plans
            </Link>
          </div>
        </section>

      </div>
    </div>
  );
}
