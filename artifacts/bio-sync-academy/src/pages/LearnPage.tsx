import { Link } from "react-router-dom";
import PageMeta from "../components/PageMeta";
import { BookOpen, PlayCircle, Clock, Star, Lock, ChevronRight } from "lucide-react";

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
  },
  {
    id: 7,
    title: "Pediatrics Knowledge Hub — Cheat Sheets, Video & NGN Practice",
    category: "Pediatrics",
    duration: "Self-paced",
    rating: 5.0,
    enrolled: 0,
    free: true,
    thumbnail: "bg-gradient-to-br from-pink-900/40 to-pink-700/20",
    href: "/pediatrics",
    badge: "New",
  },
];

const CATEGORIES = ["All", "Pharmacology", "Med-Surg", "Maternal-Child", "Pediatrics", "Mental Health", "Prioritization", "Fundamentals"];

export default function LearnPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageMeta
        title="Learn — Bio-Sync Academy"
        description="Structured nursing education resources for NCLEX prep, pharmacology, clinical skills, and more — learn at your own pace with Bio-Sync Academy."
        path="/learn"
      />
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3 mb-2">
          <BookOpen className="w-8 h-8 text-[#D1A84B]" />
          Learn
        </h1>
        <p className="text-[#8A9BB0]">Video lessons and guided content from nursing experts</p>
      </div>

      {/* Category filter */}
      <div className="mb-8 overflow-x-auto pb-2">
        <div className="flex gap-2 min-w-max">
          {CATEGORIES.map((cat, i) => (
            <button
              key={cat}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                i === 0
                  ? "bg-[#D1A84B] text-white"
                  : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/30"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Lesson grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {LESSONS.map((lesson) => {
          const dest = (lesson as any).href ?? `/learn/${slugify(lesson.title)}`;
          return (
          <Link
            key={lesson.id}
            to={dest}
            className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden hover:border-[#D1A84B]/40 transition-all group block"
          >
            {/* Thumbnail */}
            <div className={`h-36 ${lesson.thumbnail} flex items-center justify-center relative`}>
              <PlayCircle className="w-12 h-12 text-white/50 group-hover:text-white/80 transition-colors" />
              {(lesson as any).badge && (
                <div className="absolute top-3 left-3 bg-pink-500/90 rounded-full px-2 py-0.5">
                  <span className="text-[10px] text-white font-bold">{(lesson as any).badge}</span>
                </div>
              )}
              {!lesson.free && (
                <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#070B14]/80 border border-[#D1A84B]/40 rounded-full px-2 py-0.5">
                  <Lock className="w-3 h-3 text-[#D1A84B]" />
                  <span className="text-[10px] text-[#D1A84B] font-medium">Pro</span>
                </div>
              )}
              {lesson.free && (
                <div className="absolute top-3 right-3 bg-green-500/20 border border-green-500/40 rounded-full px-2 py-0.5">
                  <span className="text-[10px] text-green-400 font-medium">Free</span>
                </div>
              )}
            </div>

            {/* Content */}
            <div className="p-5">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[10px] font-bold text-[#8A9BB0] uppercase tracking-wider">{lesson.category}</span>
              </div>
              <h3 className="text-white font-semibold text-sm leading-snug mb-3 group-hover:text-[#D1A84B] transition-colors">
                {lesson.title}
              </h3>
              <div className="flex items-center justify-between text-xs text-[#8A9BB0]">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {lesson.duration}
                  </span>
                  <span className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-[#D1A84B]" /> {lesson.rating}
                  </span>
                </div>
                {lesson.enrolled > 0 && <span>{lesson.enrolled.toLocaleString()} enrolled</span>}
              </div>
            </div>
          </Link>
          );
        })}
      </div>

      {/* CTA */}
      <div className="mt-12 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="text-xl font-bold text-white mb-1">Unlock all lessons with Pro</h2>
          <p className="text-[#8A9BB0] text-sm">Get access to 200+ lessons, video walkthroughs, and AI-generated summaries.</p>
        </div>
        <button className="shrink-0 px-6 py-3 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold transition-colors whitespace-nowrap">
          Start Free Trial
        </button>
      </div>
    </div>
  );
}
