import PageMeta from "../components/PageMeta";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Search, Star, ThumbsUp, BookOpen, HelpCircle, SlidersHorizontal } from "lucide-react";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type ContentStatus = "official" | "adapted" | "vetted" | "community" | "ai-generated";
type ContentType = "Pathway" | "Quiz" | "Cheat Sheet" | "Study Guide" | "Flashcards" | "Notes";

interface ContentItem {
  id: number;
  title: string;
  author: string;
  subject: string;
  type: ContentType;
  status: ContentStatus;
  upvotes: number;
  enrollments: number;
  rating: number;
  description: string;
  featured?: boolean;
}

const STATUS_META: Record<ContentStatus, { label: string; cls: string }> = {
  official:     { label: "🏛️ Official",        cls: "bg-[#D1A84B]/15 text-[#D1A84B] border-[#D1A84B]/30" },
  adapted:      { label: "✅ Adapted",          cls: "bg-green-500/15 text-green-400 border-green-500/30" },
  vetted:       { label: "🔍 Vetted",           cls: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  community:    { label: "👥 Community",        cls: "bg-purple-500/15 text-purple-400 border-purple-500/30" },
  "ai-generated": { label: "🤖 AI-Generated",  cls: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30" },
};

const TYPE_ICON: Record<ContentType, typeof BookOpen> = {
  Pathway: BookOpen,
  Quiz: HelpCircle,
  "Cheat Sheet": BookOpen,
  "Study Guide": BookOpen,
  Flashcards: BookOpen,
  Notes: BookOpen,
};

const ITEMS: ContentItem[] = [
  {
    id: 1, title: "Top 50 Pharm NCLEX Questions", author: "Bio-Sync Team", subject: "Pharmacology",
    type: "Quiz", status: "official", upvotes: 842, enrollments: 1204, rating: 4.9,
    description: "High-yield pharmacology questions targeting the most-tested drug classes on the NCLEX-RN.",
    featured: true,
  },
  {
    id: 2, title: "Beta-Blockers Mastery Pathway", author: "Bio-Sync Team", subject: "Pharmacology",
    type: "Pathway", status: "official", upvotes: 631, enrollments: 892, rating: 4.8,
    description: "Step-by-step Duolingo-style pathway — mechanism, uses, nursing considerations.",
  },
  {
    id: 3, title: "ABG Interpretation Flowchart", author: "Nurse_Sam", subject: "Med-Surg",
    type: "Cheat Sheet", status: "vetted", upvotes: 389, enrollments: 543, rating: 4.7,
    description: "Visual flowchart for interpreting arterial blood gases — from pH to compensation.",
  },
  {
    id: 4, title: "Pediatric Milestone Cheat Sheet", author: "Emily K.", subject: "Pediatrics",
    type: "Cheat Sheet", status: "community", upvotes: 215, enrollments: 287, rating: 4.4,
    description: "Motor, language, and social milestones from birth to 5 years — organized for NCLEX.",
  },
  {
    id: 5, title: "Fluid & Electrolyte Quick Reference", author: "Bio-Sync Team", subject: "Fundamentals",
    type: "Study Guide", status: "official", upvotes: 724, enrollments: 1089, rating: 4.8,
    description: "Electrolyte imbalances, IV fluid types, and clinical management in a scannable reference.",
  },
  {
    id: 6, title: "OB/GYN Labor Stages Breakdown", author: "Jessica M.", subject: "Maternal-Child",
    type: "Notes", status: "community", upvotes: 156, enrollments: 198, rating: 4.2,
    description: "Stages of labor: cervical changes, fetal descent, maternal changes, and nursing actions.",
  },
  {
    id: 7, title: "NCLEX Prioritization Framework", author: "Bio-Sync Team", subject: "NCLEX Prep",
    type: "Study Guide", status: "official", upvotes: 912, enrollments: 1342, rating: 4.9,
    description: "ABC priority system, Maslow's hierarchy, and delegation rules — all in one guide.",
    featured: true,
  },
  {
    id: 8, title: "Insulin Peaks & Onsets Visual", author: "Carey T.", subject: "Pharmacology",
    type: "Cheat Sheet", status: "adapted", upvotes: 284, enrollments: 391, rating: 4.6,
    description: "Visual grid of rapid, short, intermediate, and long-acting insulin onset/peak/duration.",
  },
  {
    id: 9, title: "Mental Health Disorders Quick Cards", author: "David W.", subject: "Mental Health",
    type: "Flashcards", status: "community", upvotes: 134, enrollments: 167, rating: 4.1,
    description: "DSM-5 criteria for major anxiety, mood, and psychotic disorders — condensed for NCLEX.",
  },
];

const SUBJECTS = ["All Subjects", "Pharmacology", "Med-Surg", "Fundamentals", "NCLEX Prep", "Pediatrics", "Maternal-Child", "Mental Health"];
const CONTENT_TYPES = ["All Types", "Pathway", "Quiz", "Cheat Sheet", "Study Guide", "Flashcards", "Notes"];
const SORT_OPTIONS = ["Most Popular", "Highest Rated", "Most Enrolled", "Newest"] as const;

export default function DiscoveryPage() {
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("All Subjects");
  const [contentType, setContentType] = useState("All Types");
  const [sort, setSort] = useState<typeof SORT_OPTIONS[number]>("Most Popular");

  const filtered = ITEMS.filter(item => {
    const matchSubject = subject === "All Subjects" || item.subject === subject;
    const matchType = contentType === "All Types" || item.type === contentType;
    const matchSearch = !search || item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.description.toLowerCase().includes(search.toLowerCase());
    return matchSubject && matchType && matchSearch;
  }).sort((a, b) => {
    if (sort === "Highest Rated") return b.rating - a.rating;
    if (sort === "Most Enrolled") return b.enrollments - a.enrollments;
    if (sort === "Most Popular") return b.upvotes - a.upvotes;
    return b.id - a.id;
  });

  const featured = ITEMS.filter(i => i.featured);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Discovery Hub — Bio-Sync Academy"
        description="Browse community-generated nursing study pathways. Filter by topic, difficulty, and rating to find the best resources for your NCLEX prep."
        path="/discovery"
      />
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Compass className="w-8 h-8 text-[#D1A84B]" />
            Discovery Hub
          </h1>
          <p className="text-[#8A9BB0] mt-1">Browse official and community study resources</p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A9BB0]" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search content..."
            className="w-full bg-[#0D1422] border border-[#1B2331] rounded-full py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-[#8A9BB0] focus:outline-none focus:border-[#D1A84B]"
          />
        </div>
      </div>

      {/* Content status legend */}
      <div className="flex flex-wrap gap-2 mb-6">
        {Object.entries(STATUS_META).map(([key, meta]) => (
          <span key={key} className={`px-2.5 py-1 rounded-full text-xs font-medium border ${meta.cls}`}>
            {meta.label}
          </span>
        ))}
      </div>

      {/* Featured section */}
      {!search && subject === "All Subjects" && contentType === "All Types" && (
        <div className="mb-8">
          <h2 className="text-white font-semibold mb-4 flex items-center gap-2">
            <Star className="w-4 h-4 text-[#D1A84B] fill-[#D1A84B]" />
            Featured Content
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {featured.map(item => {
              const badge = STATUS_META[item.status];
              const Icon = TYPE_ICON[item.type];
              return (
                <Link key={item.id} to={`/discovery/${slugify(item.title)}`} className="bg-gradient-to-r from-[#D1A84B]/8 to-[#0D1422] border border-[#D1A84B]/25 rounded-2xl p-5 hover:border-[#D1A84B]/50 transition-colors group block">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <div className="flex items-center gap-1 text-[#D1A84B] text-xs">
                      <Star className="w-3 h-3 fill-current" /> {item.rating}
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#D1A84B]/10 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[#D1A84B]" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold group-hover:text-[#D1A84B] transition-colors">{item.title}</h3>
                      <p className="text-[#8A9BB0] text-xs mt-1 leading-snug">{item.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#1B2331]/60">
                    <span className="text-[#8A9BB0] text-xs">{item.type} · {item.subject}</span>
                    <div className="flex items-center gap-3 text-xs text-[#8A9BB0]">
                      <span className="flex items-center gap-1"><ThumbsUp className="w-3 h-3" /> {item.upvotes}</span>
                      <span>{item.enrollments.toLocaleString()} enrolled</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex gap-2 flex-1 overflow-x-auto pb-1">
          {SUBJECTS.slice(0, 5).map(s => (
            <button
              key={s}
              onClick={() => setSubject(s)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                subject === s
                  ? "bg-[#D1A84B] text-white"
                  : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#8A9BB0]" />
          <select
            value={sort}
            onChange={e => setSort(e.target.value as typeof SORT_OPTIONS[number])}
            className="bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-[#D1A84B]"
          >
            {SORT_OPTIONS.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {/* Type filter pills */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {CONTENT_TYPES.map(t => (
          <button
            key={t}
            onClick={() => setContentType(t)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
              contentType === t
                ? "bg-purple-600/20 border-purple-500/40 text-purple-300"
                : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Results grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-10 text-center max-w-lg mx-auto">
          {search ? (
            <>
              <Compass className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
              <p className="text-white font-semibold mb-1">No results for "{search}"</p>
              <p className="text-[#8A9BB0] text-sm mb-4">Try a different term or browse by subject.</p>
              <button onClick={() => { setSearch(""); setSubject("All Subjects"); setContentType("All Types"); }} className="text-[#D1A84B] hover:underline text-sm">
                Clear filters
              </button>
            </>
          ) : (
            <>
              <div className="text-4xl mb-4">📡</div>
              <h3 className="text-white font-bold text-lg mb-2">
                {subject !== "All Subjects" ? `${subject} Vault` : "This category"} is empty
              </h3>
              <p className="text-[#8A9BB0] text-sm mb-6 leading-relaxed">
                No content yet — you can be first.
                Upload your {subject !== "All Subjects" ? subject.toLowerCase() : "study"} materials and MAIA will build
                the first study pathway + question deck for this topic.
              </p>
              <a
                href="/files"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors"
              >
                Get Started →
              </a>
              <p className="text-[#8A9BB0] text-xs mt-4">
                Or browse other subjects:{" "}
                <button onClick={() => setSubject("All Subjects")} className="text-[#D1A84B] hover:underline">
                  View all content
                </button>
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map(item => {
            const badge = STATUS_META[item.status];
            const Icon = TYPE_ICON[item.type];
            return (
              <Link
                key={item.id}
                to={`/discovery/${slugify(item.title)}`}
                className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 hover:border-[#8A9BB0]/30 transition-colors group flex flex-col"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${badge.cls}`}>
                    {badge.label}
                  </span>
                  <div className="flex items-center gap-1 text-xs text-[#8A9BB0]">
                    <Star className="w-3 h-3 text-[#D1A84B] fill-[#D1A84B]" /> {item.rating}
                  </div>
                </div>

                <div className="flex items-start gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-[#1B2331] flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5 text-[#8A9BB0]" />
                  </div>
                  <div>
                    <h3 className="text-white text-sm font-bold leading-snug group-hover:text-[#D1A84B] transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-[#8A9BB0] text-xs mt-0.5">by {item.author}</p>
                  </div>
                </div>

                <p className="text-[#8A9BB0] text-xs leading-relaxed mb-4 flex-1 line-clamp-2">
                  {item.description}
                </p>

                <div className="flex items-center justify-between pt-3 border-t border-[#1B2331]/60">
                  <span className="text-[#8A9BB0] text-xs">{item.type} · {item.subject}</span>
                  <div className="flex items-center gap-3 text-xs text-[#8A9BB0]">
                    <span className="flex items-center gap-1">
                      <ThumbsUp className="w-3 h-3" /> {item.upvotes}
                    </span>
                    <span>{item.enrollments.toLocaleString()} enrolled</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
