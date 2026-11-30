import PageMeta from "../components/PageMeta";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, PlayCircle, Clock, Star, Lock, BookOpen, CheckCircle2 } from "lucide-react";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const LESSONS = [
  {
    id: 1,
    title: "Cardiovascular Pharmacology — ACE Inhibitors",
    category: "Pharmacology",
    duration: "18 min",
    rating: 4.9,
    enrolled: 312,
    free: true,
    thumbnail: "bg-gradient-to-br from-blue-900/40 to-blue-700/20",
    description:
      "A comprehensive walkthrough of ACE inhibitor pharmacology — from mechanism of action through nursing assessment priorities — designed for NCLEX mastery.",
    objectives: [
      "Explain how ACE inhibitors lower blood pressure through RAAS blockade",
      "List key indications: hypertension, heart failure, post-MI, diabetic nephropathy",
      "Identify common adverse effects: dry cough, hyperkalemia, angioedema",
      "Apply monitoring parameters and hold parameters for patients on ACE inhibitors",
    ],
  },
  {
    id: 2,
    title: "NCLEX Priority & Delegation Framework",
    category: "Prioritization",
    duration: "24 min",
    rating: 4.8,
    enrolled: 541,
    free: true,
    thumbnail: "bg-gradient-to-br from-[#D1A84B]/20 to-[#D1A84B]/5",
    description:
      "Master the ABC priority system, Maslow's hierarchy of needs, and delegation rules for RN, LPN, and UAP — the foundation for answering NCLEX priority questions correctly.",
    objectives: [
      "Apply the ABC framework to select the highest-priority patient",
      "Use Maslow's hierarchy to rank competing patient needs",
      "Correctly delegate tasks based on RN, LPN, and UAP scope of practice",
      "Differentiate stable from deteriorating patient presentations",
    ],
  },
  {
    id: 3,
    title: "Fluid & Electrolyte Imbalances — High Yield",
    category: "Med-Surg",
    duration: "31 min",
    rating: 4.7,
    enrolled: 289,
    free: false,
    thumbnail: "bg-gradient-to-br from-green-900/30 to-green-700/10",
    description:
      "A high-yield review of the most tested fluid and electrolyte imbalances on the NCLEX — covering sodium, potassium, calcium, and magnesium with clinical manifestations and nursing priorities.",
    objectives: [
      "Recall normal electrolyte reference ranges and their physiologic roles",
      "Identify the clinical signs of hypo- and hypernatremia, hypo- and hyperkalemia",
      "Select the appropriate IV fluid type based on patient status",
      "Prioritize nursing interventions for life-threatening electrolyte disorders",
    ],
  },
  {
    id: 4,
    title: "Maternal-Child: Postpartum Complications",
    category: "Maternal-Child",
    duration: "22 min",
    rating: 4.6,
    enrolled: 198,
    free: false,
    thumbnail: "bg-gradient-to-br from-purple-900/30 to-purple-700/10",
    description:
      "Focused coverage of the most common and dangerous postpartum complications — postpartum hemorrhage, infection, and thromboembolic events — with early recognition and nursing priorities.",
    objectives: [
      "Recognize the signs and causes of postpartum hemorrhage (uterine atony, lacerations, retained placenta)",
      "Identify assessment findings for postpartum infection and endometritis",
      "Apply nursing interventions for early postpartum hemorrhage management",
      "Educate patients on DVT prevention and warning signs after delivery",
    ],
  },
  {
    id: 5,
    title: "Mental Health Nursing — Therapeutic Communication",
    category: "Mental Health",
    duration: "20 min",
    rating: 4.8,
    enrolled: 427,
    free: false,
    thumbnail: "bg-gradient-to-br from-indigo-900/30 to-indigo-700/10",
    description:
      "An essential lesson on therapeutic communication techniques — what to say, what to avoid, and how to apply these skills in NCLEX mental health scenarios.",
    objectives: [
      "Apply active listening, open-ended questioning, and silence as therapeutic tools",
      "Identify non-therapeutic communication blocks: false reassurance, advice-giving, clichés",
      "Adapt communication techniques for anxiety, depression, and psychosis",
      "Respond correctly to NCLEX therapeutic communication questions",
    ],
  },
  {
    id: 6,
    title: "Pediatric Assessment — Developmental Milestones",
    category: "Pediatrics",
    duration: "15 min",
    rating: 4.7,
    enrolled: 174,
    free: false,
    thumbnail: "bg-gradient-to-br from-pink-900/30 to-pink-700/10",
    description:
      "A concise, testable review of developmental milestones across motor, language, and social domains from birth to 5 years — organized for NCLEX pediatric questions.",
    objectives: [
      "Recall expected gross and fine motor milestones by age group",
      "Identify language and social development benchmarks from birth to 5 years",
      "Recognize red flags for developmental delay requiring referral",
      "Apply milestone knowledge to pediatric NCLEX priority questions",
    ],
  },
];

export default function LearnLessonPage() {
  const { slug } = useParams<{ slug: string }>();
  const lesson = LESSONS.find(l => slugify(l.title) === slug);

  if (!lesson) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-3">Lesson not found</h1>
        <p className="text-[#8A9BB0] mb-6">This lesson may have been removed or the link is invalid.</p>
        <Link to="/learn" className="text-[#D1A84B] hover:underline">Back to Learn</Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title={`${lesson.title} — Bio-Sync Academy`}
        description={lesson.description}
        path={`/learn/${slug}`}
        noIndex
      />
      <Link to="/learn" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Learn
      </Link>

      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden mb-6">
        {/* Thumbnail */}
        <div className={`h-48 ${lesson.thumbnail} flex items-center justify-center relative`}>
          <PlayCircle className="w-16 h-16 text-white/40" />
          {!lesson.free && (
            <div className="absolute top-4 right-4 flex items-center gap-1.5 bg-[#070B14]/80 border border-[#D1A84B]/40 rounded-full px-3 py-1">
              <Lock className="w-3.5 h-3.5 text-[#D1A84B]" />
              <span className="text-xs text-[#D1A84B] font-medium">Pro</span>
            </div>
          )}
          {lesson.free && (
            <div className="absolute top-4 right-4 bg-green-500/20 border border-green-500/40 rounded-full px-3 py-1">
              <span className="text-xs text-green-400 font-medium">Free</span>
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="flex items-center gap-2 mb-2">
            <BookOpen className="w-4 h-4 text-[#D1A84B]" />
            <span className="text-xs font-bold text-[#8A9BB0] uppercase tracking-wider">{lesson.category}</span>
          </div>

          <h1 className="text-2xl font-bold text-white leading-snug mb-3">{lesson.title}</h1>
          <p className="text-[#8A9BB0] text-sm leading-relaxed mb-4">{lesson.description}</p>

          <div className="flex items-center gap-6 text-sm text-[#8A9BB0] mb-6">
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" /> {lesson.duration}
            </span>
            <span className="flex items-center gap-1.5">
              <Star className="w-4 h-4 text-[#D1A84B]" /> {lesson.rating} rating
            </span>
            <span>{lesson.enrolled.toLocaleString()} enrolled</span>
          </div>

          {lesson.free ? (
            <div className="bg-[#D1A84B]/10 border border-[#D1A84B]/20 rounded-xl p-4 text-center">
              <p className="text-[#8A9BB0] text-sm">
                Video content is available to enrolled students.{" "}
                <Link to="/pricing" className="text-[#D1A84B] hover:underline">Sign up free</Link> to access.
              </p>
            </div>
          ) : (
            <div className="bg-[#1B2331]/60 border border-[#1B2331] rounded-xl p-5 text-center">
              <Lock className="w-6 h-6 text-[#D1A84B] mx-auto mb-2" />
              <p className="text-white font-medium mb-1">Pro lesson</p>
              <p className="text-[#8A9BB0] text-sm mb-4">Unlock this lesson and 200+ more with a Pro plan.</p>
              <Link
                to="/pricing"
                className="inline-block px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold text-sm transition-colors"
              >
                Upgrade to Pro
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Learning objectives */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <h2 className="text-white font-bold text-lg mb-4">What You Will Learn</h2>
        <ul className="space-y-3">
          {lesson.objectives.map((obj, i) => (
            <li key={i} className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#D1A84B] mt-0.5 shrink-0" />
              <span className="text-[#8A9BB0] text-sm leading-relaxed">{obj}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
