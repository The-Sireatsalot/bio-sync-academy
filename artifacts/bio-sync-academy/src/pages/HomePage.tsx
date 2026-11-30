import PageMeta from "../components/PageMeta";
import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { useMaia } from "../contexts/MaiaContext";
import {
  Activity, Brain, Briefcase, Calculator, CheckCircle2, Settings,
  Sparkles, Wrench, BookOpen, HelpCircle, FileQuestion, ArrowRight,
  XCircle, ChevronRight, Trophy, Flame, Pill, GraduationCap, BarChart3, Newspaper,
} from "lucide-react";
import { toast } from "sonner";
import { api, type NewsHeadline } from "../lib/api";
import { getUtcDayIndex, useDashboardDate } from "../lib/dashboardDate";
import { usePathwaysAvailability } from "../lib/pathwayVisibility";

// ─── Landing page sections ────────────────────────────────────────────────────
import SaveButton from "../components/study/SaveButton";
import MyLibrarySection from "../components/study/MyLibrarySection";

const Hero = () => {
  const [question, setQuestion] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [reply, setReply] = useState("");
  const [done, setDone] = useState(false);
  const [used, setUsed] = useState(false);

  const handleAsk = async () => {
    if (!question.trim()) return;
    if (used) return; // already used free message — don't call API again

    setUsed(true);
    setIsStreaming(true);
    setReply("");
    setDone(false);

    try {
      const res = await fetch("/api/educator/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question }),
      });

      if (res.status === 429) {
        setReply("You've already used your free question today. Sign up for 45 free credits to keep asking!");
        setDone(true);
        setIsStreaming(false);
        return;
      }

      if (!res.ok) {
        setReply("Sorry, something went wrong. Please try again.");
        setDone(true);
        setIsStreaming(false);
        return;
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") { setDone(true); break; }
          try {
            const parsed = JSON.parse(raw);
            if (parsed.content) setReply(prev => prev + parsed.content);
            if (parsed.error) setReply(parsed.error);
          } catch { /* ignore parse errors */ }
        }
      }
    } catch {
      setReply("Failed to connect. Please check your connection and try again.");
      setDone(true);
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 animate-in fade-in duration-1000">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-8 items-center">
        <div className="flex flex-col items-start space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#1B2331] bg-[#0D1422]">
            <Settings className="w-3.5 h-3.5 text-[#8A9BB0]" />
            <span className="text-xs text-[#8A9BB0] font-medium tracking-wide">
              Built for nursing school, NCLEX prep, and clinical confidence
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.1] tracking-tight">
            Start a better nursing study routine, one day at a time.
          </h1>
          <p className="text-lg text-[#8A9BB0] leading-relaxed max-w-xl">
            A guided daily routine for nursing students: know what to study, keep high-yield topics fresh, and build confidence for clinicals and the NCLEX.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto pt-2">
            <Link to="/sign-up" className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold transition-colors shadow-[0_0_20px_rgba(209,168,75,0.2)] text-center">
              Start Your Daily Routine
            </Link>
            <Link to="/sign-in" className="w-full sm:w-auto px-8 py-3.5 rounded-full border border-[#1B2331] hover:bg-[#1B2331]/50 text-white font-semibold transition-colors bg-[#0D1422]/50 text-center">
              Log In — Continue Your Routine
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1 text-sm text-[#8A9BB0]">
            <span><strong className="text-white">1,200+</strong> nursing students building consistency</span>
            <span className="text-[#D1A84B]">★ 4.9 student rating</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-[#8A9BB0]">
            <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
            <span>Start free — no credit card required. Includes 45 credits.</span>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto lg:ml-auto lg:mr-0">
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 shadow-2xl relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="flex items-center gap-4 mb-6">
              <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center border border-purple-500/30">
                <Activity className="w-6 h-6 text-purple-400" />
              </div>
              <div>
                <h3 className="text-white font-bold text-lg">Try MAIA right now</h3>
                <p className="text-[#8A9BB0] text-sm">One free question — no sign-in needed</p>
              </div>
            </div>

            {/* Reply area — shown while streaming or after done */}
            {(isStreaming || reply) && (
              <div className="mb-4 bg-[#070B14] border border-[#1B2331] rounded-xl p-4 max-h-48 overflow-y-auto">
                <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                  {reply}
                  {isStreaming && (
                    <span className="inline-flex gap-0.5 ml-1 align-middle">
                      <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </span>
                  )}
                </p>
              </div>
            )}

            {/* Sign-up CTA — shown after answer is done OR if they try a second question */}
            {done && (
              <Link
                to="/sign-up"
                className="flex items-center justify-center gap-2 w-full mb-4 px-5 py-3 rounded-xl bg-[#D1A84B]/10 border border-[#D1A84B]/40 text-[#D1A84B] font-semibold text-sm hover:bg-[#D1A84B]/20 transition-colors"
              >
                Want to keep going? Sign up for 45 free credits <ArrowRight className="w-4 h-4" />
              </Link>
            )}

            {/* Input area — hidden once they've used their free message */}
            {!done && (
              <div className="space-y-4 mb-6">
                <div className="relative">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAsk()}
                    placeholder="Ask a nursing question, e.g. What are the signs..."
                    className="w-full bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-4 text-white placeholder:text-[#8A9BB0]/60 focus:outline-none focus:border-[#D1A84B] focus:ring-1 focus:ring-[#D1A84B] transition-all pr-14"
                    disabled={isStreaming}
                  />
                  <button
                    onClick={used && !isStreaming ? undefined : handleAsk}
                    disabled={isStreaming || !question.trim()}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg bg-[#1B2331] flex items-center justify-center text-white hover:bg-[#D1A84B] transition-colors disabled:opacity-50 disabled:hover:bg-[#1B2331]"
                  >
                    {isStreaming ? (
                      <div className="flex space-x-1">
                        <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                        <div className="w-1.5 h-1.5 bg-white rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* If used but not yet done (shouldn't normally occur) or show popular questions when fresh */}
            {!used && (
              <div>
                <p className="text-xs font-medium text-[#8A9BB0] mb-3 uppercase tracking-wider">Popular questions:</p>
                <div className="space-y-2">
                  {["Quiz me on beta-blockers", "Explain serotonin syndrome", "What are signs of digoxin toxicity?"].map((q, i) => (
                    <button
                      key={i}
                      onClick={() => setQuestion(q)}
                      className="w-full text-left px-4 py-3 rounded-xl bg-[#070B14] border border-[#1B2331] text-sm text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/30 transition-all hover:-translate-y-0.5"
                    >
                      "{q}"
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* "Sign up to keep asking" shown after used but before response lands */}
            {used && !done && !isStreaming && (
              <Link
                to="/sign-up"
                className="flex items-center justify-center gap-2 w-full px-5 py-3 rounded-xl bg-[#D1A84B]/10 border border-[#D1A84B]/40 text-[#D1A84B] font-semibold text-sm hover:bg-[#D1A84B]/20 transition-colors mt-2"
              >
                Sign up to keep asking <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

const DailyRoutinePreview = () => {
  const routine = [
    ["01", "Study Plan", "Follow the next best step for today."],
    ["02", "Review Queue", "Keep high-yield concepts fresh."],
    ["03", "NCLEX Mini-Quiz", "Practice with focused questions."],
    ["04", "Daily Drug", "Learn one medication that matters."],
    ["05", "Skill of the Day", "Build clinical confidence steadily."],
    ["06", "MAIA Tutor", "Ask questions whenever you get stuck."],
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 md:pb-20">
      <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-8 items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D1A84B] mb-3">Your daily rhythm</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">Everything you need for one focused study session.</h2>
          <p className="text-[#8A9BB0] leading-relaxed">Open your dashboard and move through a simple routine designed to turn small daily sessions into lasting clinical knowledge.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {routine.map(([number, title, description]) => (
            <div key={title} className="flex gap-3 rounded-xl border border-[#1B2331] bg-[#0D1422]/70 p-4">
              <span className="text-xs font-bold text-[#D1A84B] pt-0.5">{number}</span>
              <div>
                <h3 className="text-sm font-semibold text-white">{title}</h3>
                <p className="text-xs text-[#8A9BB0] mt-1 leading-relaxed">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

const DailyBenefits = () => (
  <section className="border-y border-[#1B2331]/70 bg-[#0D1422]/40">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
      <div className="max-w-2xl mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D1A84B] mb-3">Built for consistency</p>
        <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">Why nursing students log in daily</h2>
        <p className="text-[#8A9BB0] leading-relaxed">A little structure makes it easier to keep going, even on busy clinical days.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          ["Stay on track", "A clear plan removes the guesswork and helps you use your limited study time well."],
          ["Remember more", "Spaced review and daily practice bring important medications and concepts back at the right time."],
          ["Feel ready", "Clinical skills, NCLEX questions, and MAIA support meet you where you are each day."],
        ].map(([title, description]) => (
          <div key={title} className="border-l-2 border-[#D1A84B]/60 pl-5">
            <h3 className="text-white font-semibold mb-2">{title}</h3>
            <p className="text-sm text-[#8A9BB0] leading-relaxed">{description}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

const DashboardScreenshotPlaceholder = () => (
  <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
    <div className="rounded-2xl border border-dashed border-[#D1A84B]/40 bg-[#0D1422]/50 min-h-[220px] sm:min-h-[300px] flex flex-col items-center justify-center text-center px-6">
      <BarChart3 className="w-8 h-8 text-[#D1A84B]/70 mb-4" />
      <h2 className="text-lg font-semibold text-white">Your study dashboard, at a glance</h2>
      <p className="text-sm text-[#8A9BB0] mt-2 max-w-md">A dashboard preview is coming soon. For now, start your routine and see your own progress after you log in.</p>
    </div>
  </section>
);

const FeatureCards = () => {
  const features = [
    { title: "MAIA nursing tutor", icon: Briefcase, description: "Ask clinical, pharmacology, pathophysiology, and NCLEX questions with step-by-step teaching.", link: "/sign-up" },
    { title: "Clinical tools", icon: Calculator, description: "Use drug interaction screening, dosing label extraction, cascade graphs, and NCLEX practice.", link: "/sign-up" },
    { title: "AI tool builder", icon: Wrench, description: "Request nursing calculators and study tools. Approved tools become available to the community.", link: "/sign-up" },
    { title: "Drug cards", icon: Brain, description: "Search a large FDA-backed drug directory and study high-yield nursing considerations.", link: "/sign-up" },
  ];
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20 border-t border-[#1B2331]/50">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {features.map((feature, i) => (
          <Link key={i} to={feature.link} className="group bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 hover:border-[#D1A84B]/50 hover:-translate-y-1 transition-all duration-300 block">
            <div className="w-12 h-12 rounded-xl bg-[#070B14] border border-[#1B2331] flex items-center justify-center mb-5 group-hover:border-[#D1A84B]/30 transition-colors">
              <feature.icon className="w-6 h-6 text-[#D1A84B]" />
            </div>
            <h3 className="text-white font-bold text-lg mb-3">{feature.title}</h3>
            <p className="text-[#8A9BB0] text-sm leading-relaxed mb-4">{feature.description}</p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D1A84B] group-hover:gap-2 transition-all">
              Explore <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};

const Disclaimer = () => (
  <div className="max-w-4xl mx-auto px-4 text-center py-12">
    <p className="text-xs text-[#8A9BB0]/60 leading-relaxed">
      Bio-Sync Academy is for education and study support only. It is not medical advice and does not replace instructors, pharmacists, providers, facility policy, or clinical judgment.
    </p>
  </div>
);

// ─── Inline NCLEX Test Experience ────────────────────────────────────────────

const CATEGORIES = ["All", "Pharmacology", "Fundamentals", "Med-Surg", "Maternal-Child", "Pediatrics", "Mental Health", "Prioritization"];

const normalizeQuestion = (raw: any) => {
  if (!raw) return null;
  if (Array.isArray(raw.options) && typeof raw.options[0] === "string") {
    const opts = (raw.options as string[]).map((text, i) => ({
      id: i,
      letter: text[0],
      text: text.slice(3).trim(),
    }));
    const correctIdx = opts.findIndex(o => o.letter === raw.correct);
    return { ...raw, options: opts, correctOptionId: correctIdx };
  }
  return raw;
};

const TestMePanel = () => {
  const [category, setCategory] = useState("All");
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [excludeIds, setExcludeIds] = useState<string[]>([]);

  const { data: rawQuestion, refetch: fetchNext, isFetching } = useQuery({
    queryKey: ["dashboardNclexQuestion", category],
    queryFn: () =>
      api.nclex.question({
        categories: category === "All" ? undefined : [category.toLowerCase().replace(" ", "-")],
        types: ["multiple-choice"],
        exclude: excludeIds,
      }),
    refetchOnWindowFocus: false,
  });

  const question = normalizeQuestion(rawQuestion);
  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;

  const handleSelect = (optionId: number) => {
    if (isRevealed) return;
    setSelectedAnswer(optionId);
    setIsRevealed(true);
    setAnsweredCount(prev => prev + 1);
    if (question && optionId === question.correctOptionId) {
      setCorrectCount(prev => prev + 1);
      toast.success("Correct! Great job.");
    } else {
      toast.error("Incorrect — review the rationale.");
    }
    if (question) setExcludeIds(prev => [...prev, question.id]);
  };

  const handleNext = () => {
    setSelectedAnswer(null);
    setIsRevealed(false);
    fetchNext();
  };

  return (
    <div className="animate-in fade-in duration-300">
      {/* Header row: category pills + score */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="overflow-x-auto pb-1">
          <div className="flex gap-2 min-w-max">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => { setCategory(cat); setSelectedAnswer(null); setIsRevealed(false); }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                  category === cat
                    ? "bg-[#D1A84B] text-white"
                    : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {answeredCount > 0 && (
            <div className="flex items-center gap-2 bg-[#0D1422] border border-[#1B2331] rounded-xl px-4 py-2 text-sm">
              <Trophy className="w-4 h-4 text-[#D1A84B]" />
              <span className="text-[#8A9BB0]">{answeredCount} answered</span>
              <span className="text-[#1B2331]">|</span>
              <span className={`font-bold ${(accuracy ?? 0) >= 70 ? "text-green-400" : "text-red-400"}`}>
                {accuracy}% accuracy
              </span>
            </div>
          )}
          <Link
            to="/nclex"
            className="flex items-center gap-1 text-xs text-[#D1A84B] hover:underline whitespace-nowrap"
          >
            Full bank <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Question area */}
      {isFetching ? (
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-10 flex flex-col items-center justify-center min-h-[360px]">
          <Activity className="w-10 h-10 text-[#D1A84B] animate-pulse mb-4" />
          <p className="text-[#8A9BB0]">Loading question…</p>
        </div>
      ) : question ? (
        <div className="space-y-4 animate-in fade-in">
          {/* Stem */}
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 md:p-8">
            <div className="inline-block px-3 py-1 bg-[#1B2331] text-[#8A9BB0] text-xs font-medium rounded-full mb-4 capitalize">
              {question.category}
            </div>
            <p className="text-white text-lg md:text-xl leading-relaxed font-medium">{question.stem}</p>
          </div>

          {/* Options */}
          <div className="grid grid-cols-1 gap-3">
            {question.options.map((opt: any) => {
              const isSelected = selectedAnswer === opt.id;
              const isCorrect = opt.id === question.correctOptionId;
              let cls = "bg-[#0D1422] border-[#1B2331] hover:border-[#D1A84B]/50 text-[#8A9BB0] hover:text-white cursor-pointer";
              let Icon: React.ReactNode = null;

              if (isRevealed) {
                if (isCorrect) {
                  cls = "bg-green-500/10 border-green-500/50 text-green-300 cursor-default";
                  Icon = <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />;
                } else if (isSelected) {
                  cls = "bg-red-500/10 border-red-500/50 text-red-300 cursor-default";
                  Icon = <XCircle className="w-5 h-5 text-red-400 shrink-0" />;
                } else {
                  cls = "bg-[#070B14] border-[#1B2331] text-[#8A9BB0]/40 cursor-default";
                }
              }

              return (
                <button
                  key={opt.id}
                  onClick={() => handleSelect(opt.id)}
                  disabled={isRevealed}
                  className={`w-full text-left p-4 md:p-5 rounded-xl border transition-all flex items-center justify-between gap-4 ${cls}`}
                >
                  <span className="text-sm md:text-base leading-snug">{opt.text}</span>
                  {Icon}
                </button>
              );
            })}
          </div>

          {/* Rationale + Next */}
          {isRevealed && (
            <div className="bg-[#1B2331]/40 border border-[#1B2331] rounded-2xl p-6 animate-in slide-in-from-bottom-4">
              <h3 className="text-white font-bold mb-2 flex items-center gap-2">
                <Brain className="w-4 h-4 text-[#D1A84B]" /> Rationale
              </h3>
              <p className="text-[#8A9BB0] leading-relaxed text-sm mb-6">{question.rationale}</p>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8A9BB0]">
                  {correctCount}/{answeredCount} correct this session
                </span>
                <button
                  onClick={handleNext}
                  className="flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2.5 rounded-full text-sm font-medium transition-colors"
                >
                  Next Question <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center text-[#8A9BB0] py-16">Failed to load question — try refreshing.</div>
      )}
    </div>
  );
};

// ─── Teach Me panel (pathways + featured content) ─────────────────────────────

const TeachMePanel = () => {
  const featuredContent = [
    { type: "PATHWAY", icon: BookOpen, iconBg: "bg-[#D1A84B]/20", iconColor: "text-[#D1A84B]", title: "Cardiovascular Pharmacology for Nurses", meta: "4.5", metaRight: "0 enrolled", link: "/pathways" },
    { type: "QUESTION", icon: HelpCircle, iconBg: "bg-purple-500/20", iconColor: "text-purple-400", title: "Fundamentals of Nursing NCLEX Question Bank", meta: "4.0", metaRight: "0 enrolled", link: "/nclex" },
    { type: "QUESTION", icon: HelpCircle, iconBg: "bg-purple-500/20", iconColor: "text-purple-400", title: "Maternal-Child NCLEX Question Bank", meta: "4.0", metaRight: "0 enrolled", link: "/nclex" },
  ];

  return (
    <div className="animate-in fade-in duration-300">
      {/* Start pathway CTA */}
      <div className="flex flex-col items-center justify-center py-8 mb-8">
        <div className="w-16 h-16 rounded-2xl bg-purple-500/20 flex items-center justify-center mb-6 border border-purple-500/30">
          <BookOpen className="w-8 h-8 text-purple-400" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Start your first pathway</h2>
        <p className="text-[#8A9BB0] text-center max-w-md mb-6 text-sm">
          Upload your nursing textbooks or notes and MAIA will generate a personalized study pathway with lessons and quizzes.
        </p>
        <Link
          to="/pathways"
          className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-3 rounded-full font-medium transition-colors"
        >
          <span className="text-lg leading-none">+</span> Create a pathway
        </Link>
      </div>

      {/* Featured Content */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-white">Featured Content</h2>
        <Link to="/discovery" className="text-sm text-[#D1A84B] hover:underline flex items-center gap-1">
          Explore <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {featuredContent.map((item, i) => (
          <Link
            key={i}
            to={item.link}
            className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 hover:border-[#D1A84B]/50 transition-all hover:-translate-y-1 group"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className={`w-6 h-6 rounded-md ${item.iconBg} flex items-center justify-center`}>
                <item.icon className={`w-3.5 h-3.5 ${item.iconColor}`} />
              </div>
              <span className="text-[10px] font-bold text-[#8A9BB0] uppercase tracking-wider">{item.type}</span>
            </div>
            <h3 className="text-white font-bold text-sm mb-2 group-hover:text-[#D1A84B] transition-colors">{item.title}</h3>
            <div className="flex items-center gap-2 text-xs text-[#8A9BB0]">
              <span className="text-[#D1A84B]">★ {item.meta}</span>
              <span>{item.metaRight}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

// ─── Dashboard (authenticated home) — 7-section daily study hub ───────────────

/** Section wrapper: heading label above the card, muted description below it. */
const DashSection = ({ heading, description, children }: { heading: string; description: string; children: React.ReactNode }) => (
  <section>
    <h2 className="text-base md:text-sm font-bold text-white uppercase tracking-wider mb-3">{heading}</h2>
    {children}
    <p className="text-sm text-[#8A9BB0] mt-3 leading-relaxed">{description}</p>
  </section>
);

/** Reusable dashboard card: consistent padding, rounded corners, shadow, fade-in, hover lift.
 *  `tier` scales visual weight: primary (largest, slide-up) > secondary > tertiary. */
type CardTier = "primary" | "secondary" | "tertiary";
const TIER_CLS: Record<CardTier, string> = {
  primary: "p-6 md:p-8 shadow-lg border-[#D1A84B]/25 animate-slide-up",
  secondary: "p-6 shadow-md animate-fade-in",
  tertiary: "p-5 shadow-md animate-fade-in",
};
const DashboardCard = ({ tier = "secondary", children }: { tier?: CardTier; children: React.ReactNode }) => (
  <div className={`bg-[#0D1422] border border-[#1B2331] rounded-xl hover-lift ${TIER_CLS[tier]}`}>
    {children}
  </div>
);

/** Blue-gradient progress bar used across Study Plan / Review Queue / Pathway tiles. */
const GradientProgressBar = ({ pct }: { pct: number }) => (
  <div className="w-full bg-[#1B2331] rounded-full h-2 overflow-hidden">
    <div
      className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#60A5FA] transition-all duration-500"
      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
    />
  </div>
);

const ESTIMATED_MINUTES: Record<string, number> = { lesson: 10, quiz: 15, flashcard: 5 };

const TodaysStudyPlan = () => {
  const dashboardDate = useDashboardDate();
  const { data: listData } = useQuery<{ pathways: any[] }>({
    queryKey: ["pathways-list", dashboardDate],
    queryFn: () => api.pathways.list(),
  });
  const pathway = listData?.pathways?.[0];

  const { data: progressData } = useQuery<{ completedSteps: string[] }>({
    queryKey: ["pathway-progress", pathway?.id, dashboardDate],
    queryFn: () => api.pathways.progress(pathway!.id),
    enabled: !!pathway,
  });
  const { data: detail } = useQuery<any>({
    queryKey: ["pathway-detail", pathway?.id, dashboardDate],
    queryFn: () => api.pathways.get(pathway!.id),
    enabled: !!pathway,
  });

  // First incomplete step across modules, in order
  let nextStep: any = null;
  if (detail && progressData) {
    const completed = new Set(progressData.completedSteps ?? []);
    outer: for (const mod of detail.modules ?? []) {
      for (const step of mod.steps ?? []) {
        if (!completed.has(step.id)) { nextStep = step; break outer; }
      }
    }
  }
  const minutes = nextStep ? (ESTIMATED_MINUTES[nextStep.type] ?? 10) : null;

  const totalSteps = pathway?.lessonCount ?? 0;
  const completedCount = progressData?.completedSteps?.length ?? 0;
  const planPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

  return (
    <DashSection
      heading="Today's Study Plan"
      description="A focused, bite‑sized lesson chosen to match your progress and strengthen your weak areas."
    >
      <DashboardCard tier="primary">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#D1A84B]/20 border border-[#D1A84B]/30 flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-[#D1A84B]" />
          </div>
          <h3 className="text-white font-bold text-xl md:text-lg">📘 Module of the Day</h3>
        </div>
        {pathway && (
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs text-[#8A9BB0] mb-1.5">
              <span>Progress</span>
              <span>{completedCount} of {totalSteps} steps · {planPct}%</span>
            </div>
            <GradientProgressBar pct={planPct} />
          </div>
        )}
        <ul className="space-y-2 mb-5">
          <li className="flex items-center gap-2 text-sm text-[#8A9BB0]">
            <CheckCircle2 className="w-4 h-4 text-[#D1A84B] shrink-0" /> Your next recommended study module
          </li>
          <li className="flex items-center gap-2 text-sm text-[#8A9BB0]">
            <CheckCircle2 className="w-4 h-4 text-[#D1A84B] shrink-0" />
            {minutes ? `Estimated time: ${minutes} minutes` : "Estimated time: 10–20 minutes"}
          </li>
        </ul>
        {nextStep && (
          <p className="text-sm text-white mb-4">Up next: <span className="font-semibold">{nextStep.title}</span></p>
        )}
        {pathway ? (
          <Link
            to={`/pathways/${pathway.id}`}
            className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
          >
            Start Module <ArrowRight className="w-4 h-4" />
          </Link>
        ) : (
          <Link
            to="/pathways"
            className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
          >
            Create a Pathway <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </DashboardCard>
    </DashSection>
  );
};

const ReviewQueueSection = () => {
  const dashboardDate = useDashboardDate();
  const { data: dueData } = useQuery<{ items: any[] }>({
    queryKey: ["review-due", dashboardDate],
    queryFn: () => api.review.due(),
  });
  const { data: summary } = useQuery<{ dueCount: number; currentStreak: number }>({
    queryKey: ["review-summary", dashboardDate],
    queryFn: () => api.review.summary(),
  });
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", dashboardDate],
    queryFn: () => api.dashboard.stats(),
  });

  const dueCount = dueData?.items?.length ?? 0;
  const totalReviewed = stats?.totalReviewed ?? 0;
  const reviewPct = dueCount + totalReviewed > 0
    ? Math.round((totalReviewed / (totalReviewed + dueCount)) * 100)
    : 100;

  return (
    <DashSection
      heading="Review Queue"
      description="Your personalized review queue keeps your memory sharp and builds long‑term retention."
    >
      <DashboardCard tier="secondary">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
              <Flame className="w-5 h-5 text-purple-400" />
            </div>
            <h3 className="text-white font-bold text-xl md:text-lg">🔄 Spaced Repetition Review</h3>
          </div>
          {dueCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-[#D1A84B] text-white text-xs font-bold">{dueCount} due</span>
          )}
        </div>
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-[#8A9BB0] mb-1.5">
            <span>Reviewed vs. due</span>
            <span>{reviewPct}%</span>
          </div>
          <GradientProgressBar pct={reviewPct} />
        </div>
        {dueCount === 0 ? (
          <div className="mb-5">
            <p className="text-white font-medium mb-1">You're all caught up 🎉</p>
            <p className="text-sm text-[#8A9BB0] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#D1A84B]" /> Current streak: {summary?.currentStreak ?? 0} day{(summary?.currentStreak ?? 0) === 1 ? "" : "s"}
            </p>
          </div>
        ) : (
          <ul className="space-y-2 mb-5">
            {["Flashcards due today", "Missed questions", "Weak topics"].map(label => (
              <li key={label} className="flex items-center gap-2 text-sm text-[#8A9BB0]">
                <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" /> {label}
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/review"
          className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
        >
          Start Review <ArrowRight className="w-4 h-4" />
        </Link>
      </DashboardCard>
    </DashSection>
  );
};

const DailyMiniQuiz = () => {
  const navigate = useNavigate();
  const { send } = useMaia();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const [correctLetter, setCorrectLetter] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [grading, setGrading] = useState(false);

  const dashboardDate = useDashboardDate();
  const { data } = useQuery({
    queryKey: ["mini-quiz", dashboardDate],
    queryFn: () => api.dashboard.miniQuiz(),
    staleTime: 60 * 60_000,
  });

  const { data: historyData } = useQuery({
    queryKey: ["mini-quiz-history", dashboardDate],
    queryFn: () => api.dashboard.quizHistory(),
    staleTime: 5 * 60_000,
  });

  const recentScores = historyData?.scores ?? [];

  const questions = data?.questions ?? [];
  const q = questions[idx];

  useEffect(() => {
    setExpanded(false);
    setIdx(0);
    setSelected(null);
    setRevealed(false);
    setLastCorrect(null);
    setCorrectLetter(null);
    setScore(0);
    setFinished(false);
    setGrading(false);
  }, [dashboardDate]);

  const handleAnswer = async (optionIdx: number) => {
    if (!q || revealed || grading) return;
    setGrading(true);
    setSelected(optionIdx);
    const letter = q.options[optionIdx]?.[0];
    try {
      const result = await api.nclex.gradeAnswer(q.id, { letter });
      setLastCorrect(result.correct);
      setCorrectLetter(typeof result.correctAnswer === "string" ? result.correctAnswer : null);
      if (result.correct) setScore(s => s + 1);
      setRevealed(true);
    } catch {
      toast.error("Could not grade that answer. Try again.");
      setSelected(null);
    } finally {
      setGrading(false);
    }
  };

  const handleNext = () => {
    if (idx < questions.length - 1) {
      setIdx(i => i + 1);
      setSelected(null);
      setRevealed(false);
      setLastCorrect(null);
      setCorrectLetter(null);
    } else {
      handleFinish(score);
    }
  };

  const handleFinish = async (finalScore: number) => {
    setFinished(true);
    try {
      await api.dashboard.saveScore({ score: finalScore, total: questions.length, date: dashboardDate });
      queryClient.invalidateQueries({ queryKey: ["mini-quiz-history", dashboardDate] });
    } catch {
      // Non-critical — quiz still shows result even if save fails
    }
  };

  const askMaia = () => {
    send(`I just took my daily 5-question NCLEX mini-quiz and scored ${score}/${questions.length}. Can you break down the topics covered and help me understand what I got wrong? Topics: ${questions.map(qq => qq.category).join(", ")}.`);
    navigate("/maia");
  };

  // Mini trend bar: last 3 days oldest→newest
  const trendDots = [...recentScores].reverse().slice(-3);

  return (
    <DashSection
      heading="Daily NCLEX Mini‑Quiz"
      description="A quick daily challenge to reinforce core NCLEX concepts and track your improvement."
    >
      <DashboardCard tier="secondary">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-green-500/20 border border-green-500/30 flex items-center justify-center">
            <FileQuestion className="w-5 h-5 text-green-400" />
          </div>
          <h3 className="text-white font-bold text-xl md:text-lg">❓ 5‑Question Adaptive Quiz</h3>
        </div>

        {!expanded ? (
          <>
            {trendDots.length > 0 ? (
              <div className="flex items-end gap-2 mb-4">
                {trendDots.map((s) => {
                  const pct = Math.round((s.score / s.total) * 100);
                  const barH = Math.max(8, Math.round((pct / 100) * 40));
                  const color = pct >= 80 ? "bg-green-400" : pct >= 60 ? "bg-[#D1A84B]" : "bg-red-400";
                  return (
                    <div key={s.date} className="flex flex-col items-center gap-1">
                      <span className="text-[10px] text-[#8A9BB0]">{pct}%</span>
                      <div className={`w-5 rounded-sm ${color}`} style={{ height: barH }} />
                      <span className="text-[9px] text-[#8A9BB0]">{s.date.slice(5)}</span>
                    </div>
                  );
                })}
                <span className="text-xs text-[#8A9BB0] ml-1 self-center">recent scores</span>
              </div>
            ) : (
              <ul className="space-y-2 mb-5">
                {["Auto‑generated", "Instant explanations"].map(label => (
                  <li key={label} className="flex items-center gap-2 text-sm text-[#8A9BB0]">
                    <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" /> {label}
                  </li>
                ))}
              </ul>
            )}
            <button
              onClick={() => setExpanded(true)}
              disabled={questions.length === 0}
              className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-50 text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
            >
              Take Quiz <ArrowRight className="w-4 h-4" />
            </button>
          </>
        ) : finished ? (
          <div className="text-center py-4">
            <Trophy className="w-10 h-10 text-[#D1A84B] mx-auto mb-3" />
            <p className="text-white font-bold text-xl mb-1">{score} / {questions.length}</p>
            <p className="text-sm text-[#8A9BB0] mb-5">Nice work — come back tomorrow for a new set!</p>
            <button
              onClick={askMaia}
              className="inline-flex items-center gap-2 text-[#D1A84B] hover:underline text-sm font-medium"
            >
              Ask MAIA to break this down <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : q ? (
          <div className="animate-in fade-in">
            <p className="text-xs text-[#8A9BB0] mb-2">Question {idx + 1} of {questions.length} · <span className="capitalize">{q.category}</span></p>
            <p className="text-white text-sm md:text-base leading-relaxed font-medium mb-4">{q.stem}</p>
            <div className="space-y-2 mb-4">
              {q.options.map((opt: string, i: number) => {
                const isSel = selected === i;
                const isCorrectOpt = revealed && correctLetter !== null && opt[0] === correctLetter;
                let cls = "bg-[#070B14] border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#D1A84B]/40";
                if (revealed) {
                  if (isCorrectOpt) cls = "bg-green-500/10 border-green-500/40 text-green-300";
                  else if (isSel) cls = "bg-red-500/10 border-red-500/40 text-red-300";
                  else cls = "bg-[#070B14] border-[#1B2331] text-[#8A9BB0]/40";
                }
                return (
                  <button
                    key={i}
                    onClick={() => handleAnswer(i)}
                    disabled={revealed || grading}
                    className={`w-full text-left p-3 rounded-xl border text-sm transition-all ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {revealed && (
              <div className="animate-in fade-in">
                <p className={`text-sm font-semibold mb-2 ${lastCorrect ? "text-green-400" : "text-red-400"}`}>
                  {lastCorrect ? "Correct!" : "Incorrect"}
                </p>
                {q.rationale && (
                  <div className="mb-4">
                    <p className="text-sm text-[#8A9BB0] leading-relaxed mb-2">{q.rationale}</p>
                    <SaveButton kind="quiz_explanation" title={q.stem} content={q.rationale} />
                  </div>
                )}
                <button
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2 rounded-full text-sm font-medium transition-colors"
                >
                  {idx < questions.length - 1 ? "Next Question" : "See Score"} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#8A9BB0]">Loading today's questions…</p>
        )}
      </DashboardCard>
    </DashSection>
  );
};

const DailyDrugCard = () => {
  const dashboardDate = useDashboardDate();
  const [expanded, setExpanded] = useState(false);

  const { data: drugs } = useQuery<any[]>({
    queryKey: ["drugs-list", dashboardDate],
    queryFn: () => api.drugs.list(),
    staleTime: 60 * 60_000,
  });

  const dayIndex = getUtcDayIndex(dashboardDate);
  const drug = Array.isArray(drugs) && drugs.length > 0 ? drugs[dayIndex % drugs.length] : null;

  const { data: facts } = useQuery({
    queryKey: ["drug-facts", drug?.id],
    queryFn: () => api.drugFacts.get(drug!.id),
    enabled: !!drug && expanded,
  });

  const drugName: string | null = drug ? (drug.genericName ?? drug.name ?? drug.brandName ?? null) : null;
  // Nursing considerations text pulled from the drug fact cards when loaded
  const nursingConsiderations = (facts?.cards ?? [])
    .filter((c: any) => c.factType === "nursing")
    .map((c: any) => `${c.front} — ${c.back}`)
    .join("\n");

  useEffect(() => {
    setExpanded(false);
  }, [dashboardDate]);

  return (
    <DashSection
      heading="Daily Drug"
      description="One high‑yield medication every day to build pharmacology confidence."
    >
      <DashboardCard tier="tertiary">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
            <Pill className="w-5 h-5 text-blue-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-white font-bold text-xl md:text-lg">💊 Medication of the Day</h3>
            {drugName && <p className="text-sm text-[#D1A84B] font-medium">{drugName}</p>}
          </div>
          {drugName && (
            <SaveButton
              kind="drug"
              title={drugName}
              content={nursingConsiderations || "Mechanism of action · Nursing considerations · Side effects · Interactions"}
            />
          )}
        </div>
        <ul className="space-y-2 mb-5">
          {["Mechanism of action", "Nursing considerations", "Side effects", "Interactions"].map(label => (
            <li key={label} className="flex items-center gap-2 text-sm text-[#8A9BB0]">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" /> {label}
            </li>
          ))}
        </ul>
        {expanded && (
          <div className="mb-5 space-y-3 animate-in fade-in">
            {facts?.cards?.length ? (
              facts.cards.map((card: any) => (
                <div key={card.id} className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
                  <p className="text-xs text-[#D1A84B] uppercase tracking-wider font-semibold mb-1">{card.factType?.replace("_", " ")}</p>
                  <p className="text-sm text-white font-medium mb-1">{card.front}</p>
                  <p className="text-sm text-[#8A9BB0] leading-relaxed">{card.back}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-[#8A9BB0]">Loading drug facts…</p>
            )}
          </div>
        )}
        <button
          onClick={() => setExpanded(e => !e)}
          disabled={!drug}
          className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-50 text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
        >
          {expanded ? "Show Less" : "Learn More"} <ArrowRight className="w-4 h-4" />
        </button>
      </DashboardCard>
    </DashSection>
  );
};

// ─── Nursing News tile ────────────────────────────────────────────────────────

const NewsHeadlineCard = ({ headline }: { headline: NewsHeadline }) => {
  const [summary, setSummary] = useState("");
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const summarize = async () => {
    if (isSummarizing) return;
    // Toggle closed if we already have a summary
    if (summary && summaryOpen) { setSummaryOpen(false); return; }
    if (summary) { setSummaryOpen(true); return; }

    setSummaryOpen(true);
    setIsSummarizing(true);
    setSummary("");
    try {
      const res = await api.news.summarize({ url: headline.url });
      if (res.status === 429) {
        setSummary("You've reached today's summary limit — check back tomorrow.");
        return;
      }
      if (!res.ok) {
        setSummary("Couldn't generate a summary right now — please try again.");
        return;
      }
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") continue;
          try {
            const parsed = JSON.parse(raw);
            if (parsed.content) setSummary(prev => prev + parsed.content);
            if (parsed.error) setSummary(parsed.error);
          } catch { /* ignore parse errors */ }
        }
      }
    } catch {
      setSummary("Couldn't generate a summary right now — please try again.");
    } finally {
      setIsSummarizing(false);
    }
  };

  return (
    <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
      <div className="flex gap-3">
        {/* Thumbnail (or fallback placeholder) */}
        <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#0D1422] border border-[#1B2331] flex items-center justify-center shrink-0">
          {headline.imageUrl && !imgFailed ? (
            <img
              src={headline.imageUrl}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span className="text-2xl" aria-hidden>📰</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold text-[#D1A84B] uppercase tracking-wider mb-1">{headline.source}</p>
          <a
            href={headline.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-sm text-white font-semibold leading-snug hover:text-[#D1A84B] transition-colors"
          >
            {headline.title}
          </a>
          {headline.description && (
            <p className="text-xs text-[#8A9BB0] leading-relaxed mt-1 line-clamp-2">{headline.description}</p>
          )}
        </div>
      </div>

      {/* Streaming summary area */}
      {summaryOpen && (summary || isSummarizing) && (
        <div className="mt-3 bg-[#0D1422] border border-purple-500/20 rounded-lg p-3 animate-in fade-in">
          <p className="text-xs text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
            {summary}
            {isSummarizing && (
              <span className="inline-flex gap-0.5 ml-1 align-middle">
                <span className="w-1 h-1 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-1 h-1 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-1 h-1 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </span>
            )}
          </p>
        </div>
      )}

      <button
        onClick={summarize}
        disabled={isSummarizing}
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-purple-300 hover:text-purple-200 bg-purple-500/10 border border-purple-500/30 hover:bg-purple-500/20 px-3 py-1.5 rounded-full transition-colors disabled:opacity-60"
      >
        <Sparkles className="w-3.5 h-3.5" />
        {isSummarizing ? "Summarizing…" : summary && summaryOpen ? "Hide summary" : "Summarized by MAIA"}
      </button>
    </div>
  );
};

const NursingNewsTile = () => {
  const dashboardDate = useDashboardDate();
  const { data, isLoading, isError } = useQuery<{
    headlines: NewsHeadline[];
    date: string;
    isStale: boolean;
  }>({
    queryKey: ["nursing-news", dashboardDate],
    queryFn: () => api.news.nursing(),
    staleTime: 60 * 60_000, // server caches 24h; keep client fresh for 1h
    retry: 1,
  });

  const headlines = data?.headlines ?? [];

  return (
    <DashSection
      heading="Nursing News"
      description="Today's top headlines from trusted nursing sources — summarized by MAIA on demand."
    >
      <DashboardCard tier="tertiary">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center">
            <Newspaper className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h3 className="text-white font-bold text-xl md:text-lg">📰 Nursing News</h3>
            <p className="text-sm text-[#8A9BB0]">ANA · KFF Health News · Nursing Times</p>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map(i => (
              <div key={i} className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4 animate-pulse">
                <div className="flex gap-3">
                  <div className="w-16 h-16 rounded-lg bg-[#1B2331]/60 shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-2.5 w-16 bg-[#1B2331]/60 rounded" />
                    <div className="h-3.5 w-3/4 bg-[#1B2331]/60 rounded" />
                    <div className="h-3 w-full bg-[#1B2331]/40 rounded" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : isError || headlines.length === 0 ? (
          <p className="text-sm text-[#8A9BB0] py-6 text-center">
            Fresh news is unavailable right now — check back soon.
          </p>
        ) : (
          <div className="space-y-3">
            {data?.isStale && (
              <p className="text-xs text-[#D1A84B] bg-[#D1A84B]/10 border border-[#D1A84B]/20 rounded-lg px-3 py-2">
                Fresh news is unavailable today. Showing the most recent headlines.
              </p>
            )}
            {headlines.slice(0, 5).map((h, i) => (
              <NewsHeadlineCard key={h.url || i} headline={h} />
            ))}
          </div>
        )}
      </DashboardCard>
    </DashSection>
  );
};

const MaiaDashboardInput = () => {
  const navigate = useNavigate();
  const { send, messages, isStreaming } = useMaia();
  const [inputText, setInputText] = useState("");
  const [submitted, setSubmitted] = useState(false);
  // Index in messages[] where the user message was inserted
  const submittedAtRef = useRef(-1);

  const submit = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    submittedAtRef.current = messages.length; // user msg lands here
    setSubmitted(true);
    setInputText("");
    send(trimmed);
  };

  const userMsg = submitted && submittedAtRef.current >= 0 ? messages[submittedAtRef.current] : null;
  const replyMsg = userMsg ? messages[submittedAtRef.current + 1] : null;
  const replyContent = replyMsg?.content ?? "";
  const activelyStreaming = isStreaming && submitted;

  return (
    <DashSection
      heading="Ask MAIA"
      description="MAIA gives instant, personalized explanations, quizzes, and clinical guidance."
    >
      <DashboardCard tier="primary">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center">
            <Activity className="w-5 h-5 text-purple-400" />
          </div>
          <h3 className="text-white font-bold text-xl md:text-lg">🤖 Your AI Nursing Tutor</h3>
        </div>

        {!submitted ? (
          <>
            <textarea
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(inputText); } }}
              placeholder="Ask MAIA anything — explain a concept, quiz you, or help you prepare for clinicals."
              rows={3}
              className="w-full mx-auto text-center sm:text-left bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-3 text-white text-sm placeholder:text-[#8A9BB0]/60 focus:outline-none focus:border-[#D1A84B] focus:ring-1 focus:ring-[#D1A84B] transition-all resize-none mb-3"
            />
            <div className="flex flex-wrap gap-2 mb-4">
              {[
                "Quiz me on pharmacology",
                "Explain this concept",
                "Prepare me for clinicals",
                "Help me study cardiac meds",
                "Break down this disease",
              ].map(chip => (
                <button
                  key={chip}
                  onClick={() => setInputText(chip)}
                  className="px-3 py-1.5 rounded-full bg-[#070B14] border border-[#1B2331] text-xs text-[#8A9BB0] hover:text-white hover:border-purple-400/40 transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
            <button
              onClick={() => submit(inputText)}
              disabled={!inputText.trim()}
              className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-50 text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
            >
              Ask MAIA <Sparkles className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            {/* Question bubble */}
            {userMsg && (
              <div className="mb-3 px-4 py-3 bg-[#D1A84B]/10 border border-[#D1A84B]/20 rounded-xl text-sm text-white">
                {userMsg.content}
              </div>
            )}
            {/* Streaming reply */}
            <div className="mb-4 bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-3 max-h-56 overflow-y-auto">
              {replyContent ? (
                <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                  {replyContent}
                  {activelyStreaming && (
                    <span className="inline-flex gap-0.5 ml-1 align-middle">
                      <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </span>
                  )}
                </p>
              ) : (
                <span className="flex gap-0.5">
                  <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </span>
              )}
            </div>
            {/* Save MAIA response once streaming completes */}
            {replyContent && !activelyStreaming && (
              <div className="mb-4">
                <SaveButton
                  kind="maia_response"
                  title={userMsg?.content?.slice(0, 200) ?? "MAIA response"}
                  content={replyContent}
                />
              </div>
            )}
            {/* Actions */}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => navigate("/maia")}
                className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2 rounded-full text-sm font-medium transition-colors"
              >
                Continue in MAIA <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => { setSubmitted(false); submittedAtRef.current = -1; }}
                disabled={activelyStreaming}
                className="inline-flex items-center gap-2 border border-[#1B2331] hover:border-[#8A9BB0]/40 text-[#8A9BB0] hover:text-white px-5 py-2 rounded-full text-sm font-medium transition-colors disabled:opacity-40"
              >
                Ask another
              </button>
            </div>
          </>
        )}
      </DashboardCard>
    </DashSection>
  );
};

const NURSING_SKILLS = [
  "Reading EKG strips",
  "Foley insertion steps",
  "Wound assessment",
  "IV troubleshooting",
  "Sterile glove technique",
  "NG tube insertion and verification",
  "Tracheostomy care",
  "Blood transfusion safety checks",
  "Medication administration rights",
  "Central line dressing changes",
  "Chest tube management",
  "Insulin administration and mixing",
  "Blood glucose monitoring",
  "Oxygen delivery devices",
  "Suctioning technique",
  "Restraint application and monitoring",
  "Fall risk assessment",
  "Pressure injury staging",
  "Pain assessment scales",
  "SBAR handoff communication",
];

const SkillsMicroLesson = () => {
  const dashboardDate = useDashboardDate();
  const navigate = useNavigate();
  const { send } = useMaia();
  const skill = NURSING_SKILLS[getUtcDayIndex(dashboardDate) % NURSING_SKILLS.length];

  const viewSkill = () => {
    send(`Teach me about ${skill}`);
    navigate("/maia");
  };

  return (
    <DashSection
      heading="Skills Micro‑Lesson"
      description="Daily micro‑skills build confidence for labs, clinicals, and real‑world practice."
    >
      <DashboardCard tier="tertiary">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-500/30 flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-teal-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-white font-bold text-xl md:text-lg">🩺 Skill of the Day</h3>
            <p className="text-sm text-[#D1A84B] font-medium">{skill}</p>
          </div>
          <SaveButton
            kind="skill"
            title={skill}
            content="Daily nursing skill micro-lesson — ask MAIA to walk you through the steps, key safety checks, and common pitfalls."
          />
        </div>
        <ul className="space-y-2 mb-2">
          <li className="flex items-center gap-2 text-sm text-[#8A9BB0]">
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" /> Short, visual micro‑lesson
          </li>
        </ul>
        <p className="text-xs text-[#8A9BB0]/70 mb-1 mt-3">Example topics:</p>
        <ul className="space-y-1.5 mb-5">
          {["Reading EKG strips", "Foley insertion steps", "Wound assessment", "IV troubleshooting"].map(topic => (
            <li key={topic} className="flex items-center gap-2 text-sm text-[#8A9BB0]">
              <ChevronRight className="w-3.5 h-3.5 text-teal-400 shrink-0" /> {topic}
            </li>
          ))}
        </ul>
        <button
          onClick={viewSkill}
          className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
        >
          View Skill <ArrowRight className="w-4 h-4" />
        </button>
      </DashboardCard>
    </DashSection>
  );
};

/** Streak tile: 🔥 flame + current/longest streak; accent goes gold at 7 days, blue at 30. */
const StreakTile = ({ currentStreak, longestStreak }: { currentStreak: number; longestStreak: number }) => {
  const accent = currentStreak >= 30 ? "#3B82F6" : currentStreak >= 7 ? "#F59E0B" : null;
  return (
    <div
      className="bg-[#070B14] border rounded-xl p-4 transition-colors"
      style={accent
        ? { borderColor: `${accent}80`, boxShadow: `0 0 12px ${accent}33` }
        : { borderColor: "#1B2331" }}
    >
      <p className="text-2xl font-bold flex items-center gap-1.5" style={{ color: accent ?? "#D1A84B" }}>
        <span aria-hidden>🔥</span> {currentStreak}
      </p>
      <p className="text-xs text-[#8A9BB0] mt-1">Daily streak</p>
      <p className="text-[11px] text-[#8A9BB0]/70 mt-2">Longest: {longestStreak} day{longestStreak === 1 ? "" : "s"}</p>
    </div>
  );
};

const DashboardProgressTracker = () => {
  const dashboardDate = useDashboardDate();
  const { data: listData } = useQuery<{ pathways: any[] }>({
    queryKey: ["pathways-list", dashboardDate],
    queryFn: () => api.pathways.list(),
  });
  const pathway = listData?.pathways?.[0];

  const { data: progressData } = useQuery<{ completedSteps: string[] }>({
    queryKey: ["pathway-progress", pathway?.id, dashboardDate],
    queryFn: () => api.pathways.progress(pathway!.id),
    enabled: !!pathway,
  });
  const { data: summary } = useQuery<{ currentStreak: number; longestStreak: number }>({
    queryKey: ["review-summary", dashboardDate],
    queryFn: () => api.review.summary(),
  });
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats", dashboardDate],
    queryFn: () => api.dashboard.stats(),
  });
  const { data: quizHistory } = useQuery({
    queryKey: ["mini-quiz-history", dashboardDate],
    queryFn: () => api.dashboard.quizHistory(),
    staleTime: 5 * 60_000,
  });

  const totalSteps = pathway?.lessonCount ?? 0;
  const completedCount = progressData?.completedSteps?.length ?? 0;
  const pct = totalSteps > 0 ? Math.min(100, Math.round((completedCount / totalSteps) * 100)) : 0;
  const avg7 = quizHistory?.avg7 ?? null;

  return (
    <DashSection
      heading="Progress Tracker"
      description="Track your growth and stay motivated with simple, meaningful progress indicators."
    >
      <DashboardCard tier="secondary">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-[#D1A84B]/20 border border-[#D1A84B]/30 flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-[#D1A84B]" />
          </div>
          <h3 className="text-white font-bold text-xl md:text-lg">Your Progress</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
            <p className="text-2xl font-bold text-[#D1A84B]">{pct}%</p>
            <p className="text-xs text-[#8A9BB0] mt-1">Pathway completion</p>
            <div className="mt-3">
              <GradientProgressBar pct={pct} />
            </div>
          </div>
          <StreakTile currentStreak={summary?.currentStreak ?? 0} longestStreak={summary?.longestStreak ?? 0} />
          <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
            <p className="text-2xl font-bold text-[#D1A84B]">{stats?.totalReviewed ?? 0}</p>
            <p className="text-xs text-[#8A9BB0] mt-1">Total questions answered</p>
          </div>
          <div className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4">
            {avg7 !== null ? (
              <>
                <p className="text-2xl font-bold text-[#D1A84B]">{avg7}%</p>
                <p className="text-xs text-[#8A9BB0] mt-1">7-day quiz avg</p>
                <div className="w-full bg-[#1B2331] rounded-full h-1.5 mt-3 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${avg7 >= 80 ? "bg-green-400" : avg7 >= 60 ? "bg-[#D1A84B]" : "bg-red-400"}`}
                    style={{ width: `${avg7}%` }}
                  />
                </div>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold text-[#8A9BB0]/40">—</p>
                <p className="text-xs text-[#8A9BB0] mt-1">7-day quiz avg</p>
                <p className="text-[10px] text-[#8A9BB0]/60 mt-2">Take a quiz to start tracking</p>
              </>
            )}
          </div>
        </div>
        <Link
          to="/pathways"
          className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-2.5 rounded-full text-sm font-medium transition-colors"
        >
          View Full Progress <ArrowRight className="w-4 h-4" />
        </Link>
      </DashboardCard>
    </DashSection>
  );
};

const CheatSheetHubs = () => {
  const hubs = [
    { label: "Pharmacology", description: "Drug classes, safety, and nursing checks", to: "/pharmacology" },
    { label: "Pediatrics", description: "Growth, development, and pediatric care", to: "/pediatrics" },
    { label: "Med-Surg", description: "High-yield adult health and critical care", to: "/medsurg" },
    { label: "Medication Math", description: "Dosage, IV rates, and calculation safety", to: "/medmath" },
  ];

  return (
    <DashSection
      heading="Cheat Sheet Hubs"
      description="Open a focused nursing topic hub for downloadable cheat sheets and practice questions."
    >
      <DashboardCard tier="primary">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {hubs.map(hub => (
            <Link
              key={hub.to}
              to={hub.to}
              className="rounded-xl border border-[#1B2331] bg-[#070B14] p-4 hover:border-[#D1A84B]/50 transition-colors"
            >
              <span className="block font-semibold text-white">{hub.label}</span>
              <span className="mt-1 block text-sm text-[#8A9BB0]">{hub.description}</span>
            </Link>
          ))}
        </div>
      </DashboardCard>
    </DashSection>
  );
};

const QuickLinks = () => {
  const navigate = useNavigate();
  const { send } = useMaia();
  const { canAccessPathways } = usePathwaysAvailability();

  const links: Array<{ label: string; to?: string; action?: () => void }> = [
    ...(canAccessPathways ? [{ label: "NCLEX Pathways", to: "/pathways" }] : []),
    { label: "Flashcards", to: "/flashcards" },
    { label: "Drug Index", to: "/drugs" },
    {
      label: "Skills Library",
      action: () => { send("Show me today's skills list"); navigate("/maia"); },
    },
    { label: "MAIA Tutor", to: "/maia" },
  ];

  const pillCls = "px-5 py-2.5 rounded-full bg-[#0D1422] border border-[#1B2331] text-sm text-[#8A9BB0] hover:text-white hover:border-[#D1A84B]/50 transition-colors";

  return (
    <nav className="flex flex-wrap gap-3">
      {links.map(link =>
        link.to ? (
          <Link key={link.label} to={link.to} className={pillCls}>{link.label}</Link>
        ) : (
          <button key={link.label} onClick={link.action} className={pillCls}>{link.label}</button>
        )
      )}
    </nav>
  );
};

// ─── "Start Your Daily Routine" flow ──────────────────────────────────────────

const ROUTINE_STEPS = [
  { id: "study-plan", label: "Study Plan" },
  { id: "review-queue", label: "Review Queue" },
  { id: "mini-quiz", label: "Mini-Quiz" },
  { id: "daily-drug", label: "Daily Drug" },
  { id: "skill", label: "Skill of the Day" },
  { id: "maia", label: "MAIA" },
] as const;

/** Wrapper that lets the routine flow scroll to + highlight a section. */
const RoutineSection = ({ id, active, children }: { id: string; active: boolean; children: React.ReactNode }) => (
  <div
    id={`routine-${id}`}
    className={`rounded-2xl transition-all duration-300 ${active ? "ring-2 ring-[#D1A84B] ring-offset-8 ring-offset-[#070B14]" : ""}`}
  >
    {children}
  </div>
);

const DailyRoutineBanner = ({ step, steps, onStart, onNext, onExit }: {
  step: number | null;
  steps: readonly { id: string; label: string }[];
  onStart: () => void;
  onNext: () => void;
  onExit: () => void;
}) => {
  if (step === null) {
    return (
      <button
        onClick={onStart}
        className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-[#D1A84B] to-[#b8923d] hover:from-[#dbb45c] hover:to-[#c69d47] text-white font-bold text-base md:text-lg px-6 py-4 rounded-xl shadow-lg transition-all hover-lift animate-fade-in"
      >
        🚀 Start Your Daily Routine <ArrowRight className="w-5 h-5" />
      </button>
    );
  }
  const current = steps[step];
  const isLast = step === steps.length - 1;
  return (
    <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#0D1422] border border-[#D1A84B]/40 rounded-xl px-5 py-4 shadow-lg animate-fade-in">
      <div className="flex items-center gap-3">
        <span className="px-2.5 py-1 rounded-full bg-[#D1A84B] text-white text-xs font-bold whitespace-nowrap">
          Step {step + 1} of {steps.length}
        </span>
        <span className="text-white font-semibold">{current.label}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onNext}
          className="inline-flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2 rounded-full text-sm font-medium transition-colors"
        >
          {isLast ? "Finish Routine" : "Next Step"} <ArrowRight className="w-4 h-4" />
        </button>
        <button
          onClick={onExit}
          className="text-sm text-[#8A9BB0] hover:text-white px-3 py-2 transition-colors"
        >
          Exit
        </button>
      </div>
    </div>
  );
};

export const DashboardPage = () => {
  const { user } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const firstName = user?.name?.split(" ")[0] ?? "";
  const [routineStep, setRoutineStep] = useState<number | null>(null);
  const routineSteps = canAccessPathways
    ? ROUTINE_STEPS
    : ROUTINE_STEPS.map((step, index) =>
        index === 0 ? { ...step, label: "Cheat Sheets" } : step,
      );

  useEffect(() => {
    if (routineStep === null) return;
    const el = document.getElementById(`routine-${routineSteps[routineStep]?.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [routineStep, routineSteps]);

  const nextRoutineStep = () => {
    setRoutineStep(s => (s === null || s >= routineSteps.length - 1 ? null : s + 1));
  };

  const isActive = (id: string) => routineStep !== null && routineSteps[routineStep]?.id === id;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
      <PageMeta
        title="Nursing Student Daily Dashboard — Bio-Sync Academy"
        description="Your personalized daily study hub for nursing school and NCLEX prep."
        path="/dashboard"
        noIndex={true}
      />
      {/* Hero */}
      <header className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
          {firstName ? `Welcome Back, ${firstName}` : "Welcome Back!"}
        </h1>
        <p className="text-[#8A9BB0]">Your personalized daily study hub. Everything you need for today is right here.</p>
      </header>

      {/* Daily routine CTA */}
      <div className="mb-8 sticky top-2 z-20">
        <DailyRoutineBanner
          step={routineStep}
          steps={routineSteps}
          onStart={() => setRoutineStep(0)}
          onNext={nextRoutineStep}
          onExit={() => setRoutineStep(null)}
        />
      </div>

      <div className="space-y-8 md:space-y-10">
        {/* Tier 1 — primary: Study Plan + MAIA (largest, most prominent) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">
          <RoutineSection id="study-plan" active={isActive("study-plan")}>
            {canAccessPathways ? <TodaysStudyPlan /> : <CheatSheetHubs />}
          </RoutineSection>
          <RoutineSection id="maia" active={isActive("maia")}><MaiaDashboardInput /></RoutineSection>
        </div>

        {/* Tier 2 — secondary: Review Queue + Mini-Quiz */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 items-start">
          <RoutineSection id="review-queue" active={isActive("review-queue")}><ReviewQueueSection /></RoutineSection>
          <RoutineSection id="mini-quiz" active={isActive("mini-quiz")}><DailyMiniQuiz /></RoutineSection>
        </div>

        {/* Tier 3 — tertiary: Daily Drug + Skill of the Day (compact) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 items-start">
          <RoutineSection id="daily-drug" active={isActive("daily-drug")}><DailyDrugCard /></RoutineSection>
          <RoutineSection id="skill" active={isActive("skill")}><SkillsMicroLesson /></RoutineSection>
          <div className="md:col-span-2"><NursingNewsTile /></div>
        </div>

        {canAccessPathways && <DashboardProgressTracker />}
        <QuickLinks />
        <MyLibrarySection />
      </div>
    </div>
  );
};

// ─── Page root ────────────────────────────────────────────────────────────────

export default function HomePage() {
  const benefits = [
    ["Daily NCLEX Study Plan", BookOpen, "Know exactly what to study next with a focused daily plan."],
    ["Daily Cheat Sheets", GraduationCap, "Review high-yield nursing concepts in a clear, practical format."],
    ["Mini Quizzes", FileQuestion, "Build confidence with short NCLEX-style practice sessions."],
    ["MAIA Clinical AI Tutor", Sparkles, "Get clear explanations when a topic does not make sense yet."],
    ["Case Studies", Briefcase, "Practice clinical judgment with realistic patient scenarios."],
    ["Skill & Drug of the Day", Pill, "Strengthen clinical skills and pharmacology one day at a time."],
  ] as const;
  const cheatSheets = [
    ["Cardiac Medications", "Beta blockers, ACE inhibitors, and key nursing checks", "from-rose-500/20"],
    ["Insulin Essentials", "Onset, peak, duration, and hypoglycemia safety", "from-blue-500/20"],
    ["Electrolyte Imbalances", "Recognize critical signs and priority interventions", "from-purple-500/20"],
    ["Lab Values", "Common ranges and what changes mean at the bedside", "from-amber-500/20"],
    ["Isolation Precautions", "Airborne, droplet, and contact precautions at a glance", "from-emerald-500/20"],
    ["Pediatric Milestones", "High-yield growth and development checkpoints", "from-cyan-500/20"],
  ];
  const ctaClass = "inline-flex items-center justify-center gap-2 rounded-full bg-[#D1A84B] px-7 py-3.5 font-semibold text-[#070B14] shadow-[0_0_28px_rgba(209,168,75,0.2)] transition hover:bg-[#e0bb62] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D1A84B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B14]";

  return (
    <main className="overflow-hidden">
      <PageMeta
        title="Daily NCLEX Training — Bio-Sync Academy"
        description="Build a smarter daily NCLEX routine with guided study plans, cheat sheets, mini quizzes, case studies, and MAIA, your clinical AI tutor."
        path="/"
      />
      <section className="relative px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(124,58,237,0.18),transparent_35%),radial-gradient(circle_at_20%_15%,rgba(209,168,75,0.12),transparent_30%)]" />
        <div className="relative mx-auto max-w-5xl text-center">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.22em] text-[#D1A84B]">A better daily study routine</p>
          <h1 className="mx-auto max-w-4xl text-4xl font-bold leading-tight text-white sm:text-6xl lg:text-7xl">
            Daily NCLEX training that actually makes sense.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#A8B5C5]">
            A guided daily routine for nursing students: know what to study, keep high-yield topics fresh, and build confidence for clinicals and the NCLEX.
          </p>
          <Link to="/sign-in" className={`${ctaClass} mt-9`}>Create Free Account <ArrowRight className="h-4 w-4" /></Link>
          <Link
            to="/sign-in"
            className="mx-auto mt-3 flex w-fit items-center justify-center rounded-full border border-[#8A9BB0]/60 px-6 py-2.5 text-sm font-semibold text-[#A8B5C5] transition hover:border-[#D1A84B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D1A84B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B14]"
          >
            Log Back In
          </Link>
          <p className="mt-4 text-sm text-[#8A9BB0]">Free to join. No credit card required.</p>
          <Link to="/models" className={`${ctaClass} mt-6`}>
            Browse our anatomy models (no login needed)
          </Link>
        </div>
      </section>

      <section className="border-y border-[#1B2331] bg-[#0D1422]/55 px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <h2 className="text-3xl font-bold text-white sm:text-4xl">What You Get Inside</h2>
            <p className="mt-3 text-sm font-semibold uppercase tracking-[0.2em] text-purple-400">Everything you need to study with purpose</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map(([title, Icon, description]) => (
              <article key={title} className="rounded-2xl border border-[#1B2331] bg-[#070B14]/75 p-6 transition hover:-translate-y-1 hover:border-[#D1A84B]/40">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-purple-400/20 bg-purple-500/10"><Icon className="h-5 w-5 text-purple-300" /></div>
                <h3 className="text-lg font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#8A9BB0]">{description}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 text-center"><Link to="/sign-in" className={ctaClass}>Join Free <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className="text-3xl font-bold text-white sm:text-4xl">See How It Works</h2>
            <p className="mt-3 text-lg font-semibold text-[#D1A84B]">Open your dashboard. Follow your plan. Make progress.</p>
            <p className="mt-4 leading-7 text-[#8A9BB0]">Your daily priorities, reviews, quizzes, and clinical learning tools stay together in one clear study hub.</p>
            <Link to="/sign-in" className={`${ctaClass} mt-7`}>Preview Dashboard <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div aria-label="Dashboard preview" className="rounded-3xl border border-[#D1A84B]/25 bg-[#0D1422] p-3 shadow-2xl shadow-purple-950/30">
            <div className="rounded-2xl border border-[#1B2331] bg-[#070B14] p-5 sm:p-7">
              <div className="mb-6 flex items-center justify-between"><div><div className="h-3 w-28 rounded bg-[#D1A84B]/70" /><div className="mt-3 h-6 w-48 rounded bg-white/90" /></div><div className="h-10 w-10 rounded-full bg-purple-500/30" /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#D1A84B]/25 bg-[#0D1422] p-5 sm:row-span-2"><div className="h-3 w-24 rounded bg-[#D1A84B]/70" /><div className="mt-5 h-4 w-4/5 rounded bg-white/70" /><div className="mt-3 h-2 w-full rounded bg-[#1B2331]"><div className="h-2 w-2/3 rounded bg-gradient-to-r from-[#D1A84B] to-purple-500" /></div><div className="mt-7 h-9 w-28 rounded-full bg-[#D1A84B]" /></div>
                <div className="rounded-xl border border-[#1B2331] bg-[#0D1422] p-5"><div className="h-3 w-20 rounded bg-purple-400/70" /><div className="mt-4 h-4 w-2/3 rounded bg-white/60" /></div>
                <div className="rounded-xl border border-[#1B2331] bg-[#0D1422] p-5"><div className="h-3 w-24 rounded bg-blue-400/70" /><div className="mt-4 flex gap-2"><div className="h-8 flex-1 rounded bg-[#1B2331]" /><div className="h-8 flex-1 rounded bg-[#1B2331]" /></div></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-[#1B2331] bg-[#0D1422]/55 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto mb-10 max-w-2xl text-center"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-purple-400">Study Smarter</p><h2 className="mt-3 text-3xl font-bold text-white sm:text-4xl">Your NCLEX Cheat Sheet Library</h2><p className="mt-4 text-[#8A9BB0]">Fast, focused refreshers for the topics nursing students need most.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cheatSheets.map(([title, description, color]) => (
              <article key={title} className={`group relative min-h-48 overflow-hidden rounded-2xl border border-[#1B2331] bg-gradient-to-br ${color} to-[#0D1422] p-6`}>
                <div className="mb-8 flex items-center justify-between"><BookOpen className="h-6 w-6 text-[#D1A84B]" /><span className="rounded-full border border-white/10 px-3 py-1 text-xs text-[#A8B5C5]">Cheat Sheet</span></div>
                <h3 className="text-xl font-semibold text-white">{title}</h3><p className="mt-2 text-sm leading-6 text-[#A8B5C5]">{description}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 text-center"><Link to="/sign-in" className={ctaClass}>Unlock All Cheat Sheets Free <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </section>

      <section className="px-4 py-20 text-center sm:px-6 sm:py-28 lg:px-8">
        <div className="mx-auto max-w-4xl rounded-3xl border border-[#D1A84B]/25 bg-[radial-gradient(circle_at_top,rgba(124,58,237,0.2),transparent_55%),#0D1422] px-6 py-14 sm:px-12">
          <h2 className="text-3xl font-bold text-white sm:text-5xl">Start Your Free BioSync Academy Account</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-[#A8B5C5]">Build a daily routine that helps nursing concepts stick and makes NCLEX preparation feel manageable.</p>
          <Link to="/sign-in" className={`${ctaClass} mt-8`}>Create Free Account <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
      <Disclaimer />
    </main>
  );
}
