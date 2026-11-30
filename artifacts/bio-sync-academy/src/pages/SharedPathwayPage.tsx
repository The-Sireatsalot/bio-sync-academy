import PageMeta from "../components/PageMeta";
import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import {
  ChevronLeft, BookOpen, HelpCircle, CheckCircle2, ChevronDown, ChevronUp, Lock, Activity,
} from "lucide-react";

interface Step {
  id: string;
  type: "lesson" | "quiz";
  title: string;
  content?: string | null;
  question?: string | null;
  options?: string[] | null;
  correct?: number | null;
}

interface Module {
  id: string;
  title: string;
  steps: Step[];
}

interface PathwayDetail {
  id: string;
  title: string;
  description: string;
  category?: string;
  difficulty?: string;
  modules: Module[];
}

function renderMarkdown(text: string) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let key = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("## ")) {
      out.push(<h2 key={key++} className="text-white font-bold text-base mt-4 mb-1">{line.slice(3)}</h2>);
      i++; continue;
    }
    if (line.startsWith("### ")) {
      out.push(<h3 key={key++} className="text-[#D1A84B] font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h3>);
      i++; continue;
    }
    if (line.startsWith("- ")) {
      const bullets: React.ReactNode[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) {
        bullets.push(
          <li key={key++} className="text-[#8A9BB0] text-sm leading-relaxed">
            {inlineMarkdown(lines[i].slice(2))}
          </li>
        );
        i++;
      }
      out.push(<ul key={key++} className="list-disc list-inside space-y-1 my-1">{bullets}</ul>);
      continue;
    }
    if (line.trim() === "") { i++; continue; }
    out.push(<p key={key++} className="text-[#8A9BB0] text-sm leading-relaxed mb-2">{inlineMarkdown(line)}</p>);
    i++;
  }
  return out;
}

function inlineMarkdown(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i} className="text-white font-semibold">{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*"))
      return <em key={i} className="text-[#D1A84B]">{part.slice(1, -1)}</em>;
    return part;
  });
}

function LessonStep({ step }: { step: Step }) {
  return (
    <div className="space-y-3">
      {step.content ? renderMarkdown(step.content) : (
        <p className="text-[#8A9BB0] text-sm">No content available.</p>
      )}
    </div>
  );
}

function QuizStep({ step }: { step: Step }) {
  const [selected, setSelected] = useState<number | null>(null);

  return (
    <div className="space-y-4">
      <p className="text-white font-medium leading-relaxed">{step.question}</p>
      <div className="space-y-2">
        {(step.options ?? []).map((opt, i) => {
          const isChosen = selected === i;
          const isCorrect = i === step.correct;
          const revealed = selected !== null;
          let cls = "border-[#1B2331] bg-[#0D1422] text-[#8A9BB0] hover:border-[#8A9BB0]/40";
          if (revealed && isChosen && isCorrect) cls = "border-green-500/60 bg-green-500/10 text-green-300";
          else if (revealed && isChosen && !isCorrect) cls = "border-red-500/60 bg-red-500/10 text-red-300";
          else if (revealed && isCorrect) cls = "border-green-500/40 bg-green-500/5 text-green-400";
          return (
            <button
              key={i}
              onClick={() => { if (!revealed) setSelected(i); }}
              disabled={revealed}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-all ${cls}`}
            >
              <span className="font-semibold mr-2">{String.fromCharCode(65 + i)}.</span>
              {opt}
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <div className={`flex items-center gap-2 text-sm font-medium ${selected === step.correct ? "text-green-400" : "text-red-400"}`}>
          <CheckCircle2 className="w-4 h-4" />
          {selected === step.correct ? "Correct!" : `The correct answer is ${String.fromCharCode(65 + (step.correct ?? 0))}.`}
        </div>
      )}
    </div>
  );
}

function ModuleAccordion({ mod, idx }: { mod: Module; idx: number }) {
  const [open, setOpen] = useState(idx === 0);
  const lessons = mod.steps.filter(s => s.type === "lesson").length;
  const quizzes = mod.steps.filter(s => s.type === "quiz").length;

  return (
    <div className="border border-[#1B2331] rounded-2xl overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-5 py-4 bg-[#0D1422] hover:bg-[#131d2e] transition-colors"
      >
        <div className="flex items-center gap-3 text-left">
          <div className="w-7 h-7 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/30 flex items-center justify-center text-[#D1A84B] text-xs font-bold shrink-0">
            {idx + 1}
          </div>
          <div>
            <p className="text-white font-semibold text-sm">{mod.title}</p>
            <p className="text-[#8A9BB0] text-xs">{lessons} lesson{lessons !== 1 ? "s" : ""}  ·  {quizzes} quiz{quizzes !== 1 ? "zes" : ""}</p>
          </div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-[#8A9BB0]" /> : <ChevronDown className="w-4 h-4 text-[#8A9BB0]" />}
      </button>

      {open && (
        <div className="divide-y divide-[#1B2331]">
          {mod.steps.map(step => (
            <div key={step.id} className="px-5 py-5">
              <div className="flex items-center gap-2 mb-4">
                {step.type === "lesson"
                  ? <BookOpen className="w-4 h-4 text-[#D1A84B]" />
                  : <HelpCircle className="w-4 h-4 text-purple-400" />}
                <span className="text-white font-semibold text-sm">{step.title}</span>
                <span className="ml-auto text-xs text-[#8A9BB0] capitalize">{step.type}</span>
              </div>
              {step.type === "lesson" ? <LessonStep step={step} /> : <QuizStep step={step} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// How long a pending "save this pathway on sign-up" intent survives in
// localStorage — long enough to cover a slow sign-up flow, short enough that
// a stale token from a much older visit doesn't surprise a later sign-up.
const PENDING_SHARE_TTL_MS = 24 * 60 * 60 * 1000;

export default function SharedPathwayPage() {
  const { token } = useParams<{ token: string }>();

  // Carries the share token through Clerk sign-up so AuthContext can save
  // this specific pathway to the new account once the user is authenticated.
  const handleSignUpClick = () => {
    if (!token) return;
    try {
      localStorage.setItem("pending_pathway_share_token", token);
      localStorage.setItem("pending_pathway_share_token_expiry", String(Date.now() + PENDING_SHARE_TTL_MS));
    } catch {
      // localStorage unavailable (e.g. private browsing) — sign-up still works,
      // it just won't auto-save the pathway.
    }
  };

  const { data: pathway, isLoading, isError } = useQuery<PathwayDetail>({
    queryKey: ["shared-pathway", token],
    queryFn: () => api.pathways.getShared(token || ""),
    enabled: !!token,
    staleTime: 60_000,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Activity className="w-10 h-10 text-[#D1A84B] animate-pulse mx-auto mb-4" />
          <p className="text-[#8A9BB0]">Loading pathway…</p>
        </div>
      </div>
    );
  }

  if (isError || !pathway) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <Lock className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4 opacity-40" />
        <h2 className="text-white font-bold text-xl mb-2">Pathway not found</h2>
        <p className="text-[#8A9BB0] mb-6">This share link is invalid or the pathway has been deleted.</p>
        <Link to="/pathways" className="text-[#D1A84B] hover:underline text-sm">← Browse Pathways</Link>
      </div>
    );
  }

  const totalSteps = pathway.modules.reduce((a, m) => a + m.steps.length, 0);
  const lessonCount = pathway.modules.reduce((a, m) => a + m.steps.filter(s => s.type === "lesson").length, 0);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 w-full">
      <PageMeta
        title={`${pathway.title} — Bio-Sync Academy`}
        description="Explore this shared nursing study pathway on Bio-Sync Academy."
        path={`/pathways/shared/${token}`}
      />
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Link to="/pathways" className="text-[#8A9BB0] hover:text-white transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <span className="text-[#8A9BB0] text-sm">Shared Pathway</span>
      </div>

      {/* Hero */}
      <div className="bg-[#0D1422] border border-purple-500/20 rounded-2xl p-6 mb-6">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="px-2.5 py-1 rounded-full text-xs font-medium border border-purple-500/30 bg-purple-500/10 text-purple-300">
            AI-Generated
          </span>
          {pathway.category && (
            <span className="px-2.5 py-1 rounded-full text-xs font-medium border border-[#1B2331] text-[#8A9BB0]">
              {pathway.category}
            </span>
          )}
          {pathway.difficulty && (
            <span className="px-2.5 py-1 rounded-full text-xs font-medium border border-[#1B2331] text-[#8A9BB0]">
              {pathway.difficulty}
            </span>
          )}
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">{pathway.title}</h1>
        <p className="text-[#8A9BB0] text-sm leading-relaxed mb-4">{pathway.description}</p>
        <div className="flex items-center gap-5 text-xs text-[#8A9BB0]">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            {pathway.modules.length} modules
          </span>
          <span className="flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            {totalSteps} steps
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {lessonCount} lessons
          </span>
        </div>
      </div>

      {/* Sign-up CTA */}
      <div className="bg-[#D1A84B]/5 border border-[#D1A84B]/20 rounded-2xl px-5 py-4 flex items-center justify-between gap-4 mb-6 flex-wrap">
        <div>
          <p className="text-white font-semibold text-sm">Want to track your progress?</p>
          <p className="text-[#8A9BB0] text-xs mt-0.5">Sign up free to save this pathway and unlock MAIA AI tutoring.</p>
        </div>
        <Link
          to="/sign-up"
          onClick={handleSignUpClick}
          className="shrink-0 px-4 py-2 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white text-sm font-semibold transition-colors"
        >
          Sign up free
        </Link>
      </div>

      {/* Modules */}
      <div className="space-y-3">
        {pathway.modules.map((mod, idx) => (
          <ModuleAccordion key={mod.id} mod={mod} idx={idx} />
        ))}
      </div>
    </div>
  );
}
