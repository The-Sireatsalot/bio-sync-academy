import { Helmet } from "react-helmet-async";
import PageMeta from "../components/PageMeta";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Star, ThumbsUp, BookOpen, HelpCircle, CheckCircle2, ChevronRight } from "lucide-react";
import { SITE_URL } from "../lib/routeMeta";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type ContentStatus = "official" | "adapted" | "vetted" | "community" | "ai-generated";
type ContentType = "Pathway" | "Quiz" | "Cheat Sheet" | "Study Guide" | "Flashcards" | "Notes";

const STATUS_META: Record<ContentStatus, { label: string; cls: string }> = {
  official:       { label: "Official",      cls: "bg-[#D1A84B]/15 text-[#D1A84B] border-[#D1A84B]/30" },
  adapted:        { label: "Adapted",        cls: "bg-green-500/15 text-green-400 border-green-500/30" },
  vetted:         { label: "Vetted",         cls: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  community:      { label: "Community",      cls: "bg-purple-500/15 text-purple-400 border-purple-500/30" },
  "ai-generated": { label: "AI-Generated",  cls: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30" },
};

const TYPE_ICON: Record<ContentType, typeof BookOpen> = {
  Pathway: BookOpen,
  Quiz: HelpCircle,
  "Cheat Sheet": BookOpen,
  "Study Guide": BookOpen,
  Flashcards: BookOpen,
  Notes: BookOpen,
};

export const DISCOVERY_ITEMS = [
  {
    id: 1,
    title: "Top 50 Pharm NCLEX Questions",
    author: "Bio-Sync Team",
    subject: "Pharmacology",
    type: "Quiz" as ContentType,
    status: "official" as ContentStatus,
    upvotes: 842,
    enrollments: 1204,
    rating: 4.9,
    description: "High-yield pharmacology questions targeting the most-tested drug classes on the NCLEX-RN.",
    topics: [
      "Safe dosage calculations and unit conversions",
      "Drug class mechanisms: beta-blockers, ACE inhibitors, diuretics",
      "High-alert and LASA medication safety",
      "Adverse effects and priority nursing interventions",
      "NCLEX-style select-all-that-apply pharmacology questions",
    ],
    objectives: [
      "Identify the most tested pharmacology categories on the NCLEX-RN",
      "Apply drug class knowledge to select-all-that-apply questions",
      "Recognize high-alert medication safety considerations",
      "Prioritize nursing actions for common adverse drug reactions",
    ],
  },
  {
    id: 2,
    title: "Beta-Blockers Mastery Pathway",
    author: "Bio-Sync Team",
    subject: "Pharmacology",
    type: "Pathway" as ContentType,
    status: "official" as ContentStatus,
    upvotes: 631,
    enrollments: 892,
    rating: 4.8,
    description: "Step-by-step Duolingo-style pathway — mechanism, uses, nursing considerations.",
    topics: [
      "Beta-1 vs Beta-2 receptor pharmacology",
      "Mechanism: reduced heart rate, contractility, and blood pressure",
      "Indications: hypertension, heart failure, angina, post-MI",
      "Contraindications: bradycardia, asthma, cardiogenic shock",
      "Nursing considerations: hold for HR < 60, monitor BP and blood glucose",
    ],
    objectives: [
      "Explain the mechanism of beta-blockers at adrenergic receptors",
      "List key indications, contraindications, and interactions",
      "Apply safe nursing care and monitoring for patients on beta-blockers",
      "Differentiate cardioselective vs non-selective beta-blockers",
    ],
  },
  {
    id: 3,
    title: "ABG Interpretation Flowchart",
    author: "Nurse_Sam",
    subject: "Med-Surg",
    type: "Cheat Sheet" as ContentType,
    status: "vetted" as ContentStatus,
    upvotes: 389,
    enrollments: 543,
    rating: 4.7,
    description: "Visual flowchart for interpreting arterial blood gases — from pH to compensation.",
    topics: [
      "Normal ABG values: pH, PaCO2, HCO3, PaO2",
      "Step-by-step interpretation: acidosis vs alkalosis",
      "Respiratory vs metabolic origin identification",
      "Compensation: partial, complete, and uncompensated",
      "Clinical scenarios: COPD, DKA, hyperventilation, renal failure",
    ],
    objectives: [
      "Apply a systematic 5-step ABG interpretation framework",
      "Distinguish respiratory from metabolic acid-base disorders",
      "Identify fully compensated vs partially compensated ABGs",
      "Connect ABG findings to priority nursing interventions",
    ],
  },
  {
    id: 4,
    title: "Pediatric Milestone Cheat Sheet",
    author: "Emily K.",
    subject: "Pediatrics",
    type: "Cheat Sheet" as ContentType,
    status: "community" as ContentStatus,
    upvotes: 215,
    enrollments: 287,
    rating: 4.4,
    description: "Motor, language, and social milestones from birth to 5 years — organized for NCLEX.",
    topics: [
      "Gross and fine motor milestones by age (0–5 years)",
      "Language and speech development benchmarks",
      "Social-emotional and cognitive milestones",
      "Red flags for developmental delay",
      "NCLEX-style developmental milestone questions",
    ],
    objectives: [
      "Recall expected developmental milestones across four domains",
      "Identify red flags that warrant developmental screening referral",
      "Apply milestone knowledge to pediatric NCLEX priority questions",
      "Differentiate normal variation from true developmental delay",
    ],
  },
  {
    id: 5,
    title: "Fluid & Electrolyte Quick Reference",
    author: "Bio-Sync Team",
    subject: "Fundamentals",
    type: "Study Guide" as ContentType,
    status: "official" as ContentStatus,
    upvotes: 724,
    enrollments: 1089,
    rating: 4.8,
    description: "Electrolyte imbalances, IV fluid types, and clinical management in a scannable reference.",
    topics: [
      "Sodium: hyponatremia and hypernatremia — causes, symptoms, treatment",
      "Potassium: hypokalemia and hyperkalemia — cardiac implications",
      "Calcium, magnesium, and phosphate imbalances",
      "IV fluid types: isotonic, hypotonic, hypertonic solutions and indications",
      "Priority nursing assessments and interventions per imbalance",
    ],
    objectives: [
      "Recall normal electrolyte ranges and clinical significance",
      "Identify priority assessment findings for each major imbalance",
      "Select appropriate IV fluid type based on patient condition",
      "Prioritize nursing interventions for life-threatening electrolyte disorders",
    ],
  },
  {
    id: 6,
    title: "OB/GYN Labor Stages Breakdown",
    author: "Jessica M.",
    subject: "Maternal-Child",
    type: "Notes" as ContentType,
    status: "community" as ContentStatus,
    upvotes: 156,
    enrollments: 198,
    rating: 4.2,
    description: "Stages of labor: cervical changes, fetal descent, maternal changes, and nursing actions.",
    topics: [
      "Stage 1 labor: latent, active, and transition phases",
      "Cervical dilation, effacement, and station benchmarks",
      "Fetal descent mechanisms and Leopold's maneuvers",
      "Stage 2 and 3 labor: pushing, delivery, and placenta expulsion",
      "Priority nursing assessments and fetal monitoring interpretation",
    ],
    objectives: [
      "Describe cervical and fetal changes across all labor stages",
      "Identify normal vs abnormal fetal heart rate patterns",
      "Apply nursing care priorities for each stage of labor",
      "Recognize complications: prolonged labor, shoulder dystocia, PPH",
    ],
  },
  {
    id: 7,
    title: "NCLEX Prioritization Framework",
    author: "Bio-Sync Team",
    subject: "NCLEX Prep",
    type: "Study Guide" as ContentType,
    status: "official" as ContentStatus,
    upvotes: 912,
    enrollments: 1342,
    rating: 4.9,
    description: "ABC priority system, Maslow's hierarchy, and delegation rules — all in one guide.",
    topics: [
      "ABC priority framework: airway, breathing, circulation triage",
      "Maslow's hierarchy applied to nursing care priorities",
      "NCLEX delegation rules: RN, LPN, and UAP scope of practice",
      "Stable vs unstable patient prioritization",
      "SBAR communication for priority handoffs",
    ],
    objectives: [
      "Apply the ABC framework to select the highest-priority NCLEX client",
      "Use Maslow's hierarchy to rank competing patient needs",
      "Correctly assign tasks using delegation rules for RN, LPN, and UAP",
      "Differentiate stable from deteriorating patient presentations",
    ],
  },
  {
    id: 8,
    title: "Insulin Peaks & Onsets Visual",
    author: "Carey T.",
    subject: "Pharmacology",
    type: "Cheat Sheet" as ContentType,
    status: "adapted" as ContentStatus,
    upvotes: 284,
    enrollments: 391,
    rating: 4.6,
    description: "Visual grid of rapid, short, intermediate, and long-acting insulin onset/peak/duration.",
    topics: [
      "Rapid-acting insulin: lispro, aspart, glulisine — onset 15 min",
      "Short-acting regular insulin — onset 30–60 min, peak 2–4 h",
      "Intermediate-acting NPH — onset 1–2 h, peak 4–12 h",
      "Long-acting: glargine and detemir — no pronounced peak",
      "Insulin safety: hypoglycemia recognition and Somogyi effect",
    ],
    objectives: [
      "Recall onset, peak, and duration for each insulin type",
      "Identify the peak timing at highest hypoglycemia risk",
      "Apply insulin administration timing relative to meals",
      "Differentiate basal from bolus insulin regimens",
    ],
  },
  {
    id: 9,
    title: "Mental Health Disorders Quick Cards",
    author: "David W.",
    subject: "Mental Health",
    type: "Flashcards" as ContentType,
    status: "community" as ContentStatus,
    upvotes: 134,
    enrollments: 167,
    rating: 4.1,
    description: "DSM-5 criteria for major anxiety, mood, and psychotic disorders — condensed for NCLEX.",
    topics: [
      "Anxiety disorders: GAD, panic disorder, PTSD, OCD diagnostic criteria",
      "Mood disorders: major depressive disorder and bipolar I/II",
      "Psychotic disorders: schizophrenia — positive and negative symptoms",
      "Personality disorders: borderline, antisocial key features",
      "Therapeutic communication techniques and safety assessment",
    ],
    objectives: [
      "Identify DSM-5 diagnostic criteria for major mental health disorders",
      "Apply therapeutic communication techniques for each disorder",
      "Recognize priority safety concerns: suicide risk, command hallucinations",
      "Select appropriate pharmacologic interventions and nursing monitoring",
    ],
  },
];

export default function DiscoveryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const item = DISCOVERY_ITEMS.find(i => slugify(i.title) === slug);

  if (!item) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-3">Resource not found</h1>
        <p className="text-[#8A9BB0] mb-6">This resource may have been removed or the link is invalid.</p>
        <Link to="/discovery" className="text-[#D1A84B] hover:underline">Back to Discovery Hub</Link>
      </div>
    );
  }

  const badge = STATUS_META[item.status];
  const Icon = TYPE_ICON[item.type];
  const canonicalUrl = `${SITE_URL}/discovery/${slug}`;

  const creativeWorkSchema = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "name": item.title,
    "description": item.description,
    "author": {
      "@type": item.status === "official" ? "Organization" : "Person",
      "name": item.author,
    },
    "learningResourceType": item.type,
    "educationalLevel": "undergraduate",
    "about": { "@type": "Thing", "name": item.subject },
    "url": canonicalUrl,
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": item.rating,
      "bestRating": "5",
      "worstRating": "1",
      "ratingCount": item.upvotes,
    },
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/RegisterAction",
      "userInteractionCount": item.enrollments,
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "Discovery Hub", "item": `${SITE_URL}/discovery` },
      { "@type": "ListItem", "position": 3, "name": item.title },
    ],
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title={`${item.title} — Discovery — Bio-Sync Academy`}
        description={item.description}
        path={`/discovery/${slug}`}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(creativeWorkSchema)}</script>
        <script type="application/ld+json">{JSON.stringify(breadcrumbSchema)}</script>
      </Helmet>

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#8A9BB0] mb-5">
        <Link to="/" className="hover:text-white transition-colors">Home</Link>
        <ChevronRight className="w-3 h-3" />
        <Link to="/discovery" className="hover:text-white transition-colors">Discovery Hub</Link>
        <ChevronRight className="w-3 h-3" />
        <span className="text-[#D1A84B] truncate">{item.title}</span>
      </nav>

      <Link to="/discovery" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Discovery Hub
      </Link>

      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${badge.cls}`}>
            {badge.label}
          </span>
          <div className="flex items-center gap-1 text-[#D1A84B] text-sm font-medium">
            <Star className="w-4 h-4 fill-current" /> {item.rating}
          </div>
        </div>

        <div className="flex items-start gap-4 mb-4">
          <div className="w-12 h-12 rounded-xl bg-[#D1A84B]/10 flex items-center justify-center shrink-0">
            <Icon className="w-6 h-6 text-[#D1A84B]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white leading-snug">{item.title}</h1>
            <p className="text-[#8A9BB0] text-sm mt-1">by {item.author} · {item.type} · {item.subject}</p>
          </div>
        </div>

        <p className="text-[#8A9BB0] leading-relaxed mb-6">{item.description}</p>

        <div className="flex items-center gap-6 text-sm text-[#8A9BB0] pt-4 border-t border-[#1B2331]">
          <span className="flex items-center gap-1.5"><ThumbsUp className="w-4 h-4" /> {item.upvotes.toLocaleString()} upvotes</span>
          <span>{item.enrollments.toLocaleString()} enrolled</span>
          <span className="capitalize">{item.type}</span>
        </div>
      </div>

      {/* Topics covered */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-6">
        <h2 className="text-white font-bold text-lg mb-4">Topics Covered</h2>
        <ul className="space-y-2.5">
          {item.topics.map((topic, i) => (
            <li key={i} className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#D1A84B] mt-0.5 shrink-0" />
              <span className="text-[#8A9BB0] text-sm leading-relaxed">{topic}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Learning objectives */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-6">
        <h2 className="text-white font-bold text-lg mb-4">Learning Objectives</h2>
        <p className="text-[#8A9BB0] text-sm mb-4">
          After completing this {item.type.toLowerCase()}, you will be able to:
        </p>
        <ol className="space-y-2.5 list-none">
          {item.objectives.map((obj, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="text-[#D1A84B] font-bold text-sm shrink-0 mt-0.5">{i + 1}.</span>
              <span className="text-[#8A9BB0] text-sm leading-relaxed">{obj}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* CTA */}
      <div className="bg-gradient-to-r from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/25 rounded-2xl p-6 text-center">
        <h2 className="text-white font-bold text-lg mb-2">Ready to start studying?</h2>
        <p className="text-[#8A9BB0] text-sm mb-4">
          Access this {item.type.toLowerCase()} and thousands more nursing resources on Bio-Sync Academy.
        </p>
        <Link
          to="/pricing"
          className="inline-block px-8 py-3 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold text-sm transition-colors"
        >
          Get Started Free
        </Link>
      </div>
    </div>
  );
}
