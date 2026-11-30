import { useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, Bot } from "lucide-react";
import { api, type DrugFactCard } from "../../lib/api";
import { useAuth } from "../../contexts/AuthContext";

type DrillMode = "flip" | "quiz";

interface DrugDrillCardProps {
  card: DrugFactCard;
  mode: DrillMode;
  cardIndex: number;
  totalCards: number;
  onGraded: (grade: "again" | "hard" | "good" | "easy") => void;
}

const FACT_TYPE_LABELS: Record<string, string> = {
  mechanism: "Mechanism of Action",
  side_effects: "Side Effects",
  nursing: "Nursing Considerations",
  safety: "Safety",
  recognition: "Recognition",
};

const FACT_TYPE_COLORS: Record<string, string> = {
  mechanism: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  side_effects: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  nursing: "text-teal-400 bg-teal-500/10 border-teal-500/20",
  safety: "text-red-400 bg-red-500/10 border-red-500/20",
  recognition: "text-purple-400 bg-purple-500/10 border-purple-500/20",
};

export default function DrugDrillCard({
  card,
  mode,
  onGraded,
}: DrugDrillCardProps) {
  const { isAuthenticated } = useAuth();
  const [flipped, setFlipped] = useState(false);
  // In quiz mode: null = unanswered; string = selected key
  const [selected, setSelected] = useState<string | null>(null);
  // Grade that was recorded to SRS (used by Next Card button)
  const [pendingGrade, setPendingGrade] = useState<"again" | "hard" | "good" | "easy" | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Cards without quiz options always render in flip mode
  const effectiveMode: DrillMode = card.quizOptions && card.quizOptions.length === 4 ? mode : "flip";

  // Stable identity: uses the drug_fact DB row UUID so SRS history is never fragmented
  const refId = `df_${card.id}`;
  const factLabel = FACT_TYPE_LABELS[card.factType] ?? card.factType;
  const factColorCls = FACT_TYPE_COLORS[card.factType] ?? "text-[#D1A84B] bg-[#D1A84B]/10 border-[#D1A84B]/20";

  /** Send grade to SRS — does NOT advance to next card. */
  const recordGrade = async (grade: "again" | "hard" | "good" | "easy") => {
    if (submitting || !isAuthenticated) return;
    setSubmitting(true);
    try {
      await api.review.grade({
        kind: "drug_fact" as any,
        refId,
        grade,
        front: card.front,
        back: card.back,
        sourceLabel: `${card.drugName} — ${factLabel}`,
      });
    } catch {
      // silently skip — study flow must not be blocked by SRS sync issues
    } finally {
      setSubmitting(false);
    }
  };

  // ── Quiz Mode ──────────────────────────────────────────────────────────────
  if (effectiveMode === "quiz") {
    const options = card.quizOptions ?? [];
    const answered = selected !== null;

    const handleQuizSelect = async (key: string) => {
      if (answered || submitting) return;
      const grade: "again" | "good" = key === card.quizCorrect ? "good" : "again";
      setSelected(key);
      setPendingGrade(grade);
      // Record SRS asynchronously — does NOT call onGraded yet
      await recordGrade(grade);
    };

    return (
      <div className="w-full">
        {/* Badge row */}
        <div className="flex items-center justify-between mb-4">
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${factColorCls}`}>
            {factLabel}
          </span>
          {card.source === "ai_only" && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Bot className="w-3 h-3" /> AI-generated
            </span>
          )}
        </div>

        {/* Question card */}
        <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-5">
          <div className="text-xs text-[#8A9BB0] uppercase tracking-wider mb-3 font-medium">Question</div>
          <p className="text-white text-base font-medium leading-relaxed">{card.front}</p>
        </div>

        {/* Options */}
        <div className="flex flex-col gap-2 mb-4">
          {options.map(opt => {
            const isCorrect = opt.key === card.quizCorrect;
            const isSelected = opt.key === selected;

            let btnCls = "w-full text-left px-4 py-3.5 rounded-xl border transition-all text-sm";
            if (!answered) {
              btnCls += " bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:border-[#D1A84B]/40 hover:text-white cursor-pointer";
            } else if (isCorrect) {
              btnCls += " bg-green-500/10 border-green-500/40 text-green-300";
            } else if (isSelected) {
              btnCls += " bg-red-500/10 border-red-500/40 text-red-300";
            } else {
              btnCls += " bg-[#0D1422] border-[#1B2331] text-[#4A5568] opacity-60";
            }

            return (
              <button
                key={opt.key}
                onClick={() => handleQuizSelect(opt.key)}
                disabled={answered || submitting}
                className={btnCls}
              >
                <span className="font-semibold mr-2">{opt.key}.</span>
                {opt.text}
                {answered && isCorrect && <span className="ml-2 text-green-400">✓</span>}
                {answered && isSelected && !isCorrect && <span className="ml-2 text-red-400">✗</span>}
              </button>
            );
          })}
        </div>

        {/* Explanation after answering */}
        {answered && (
          <div className={`rounded-xl p-4 mb-4 border ${
            selected === card.quizCorrect
              ? "bg-green-500/10 border-green-500/20 text-green-300"
              : "bg-red-500/10 border-red-500/20 text-red-300"
          }`}>
            <p className="text-sm font-medium mb-1">
              {selected === card.quizCorrect ? "✓ Correct!" : "✗ Incorrect"}
            </p>
            <p className="text-sm opacity-90">{card.back}</p>
            {card.source === "ai_only" && (
              <p className="text-amber-400/70 text-xs mt-2 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> AI-generated — verify with clinical references
              </p>
            )}
          </div>
        )}

        {/* Explicit Next Card button — only source of progression in quiz mode */}
        {answered && (
          <button
            onClick={() => onGraded(pendingGrade ?? "again")}
            className="w-full py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors"
          >
            Next Card →
          </button>
        )}
      </div>
    );
  }

  // ── Flip Mode ──────────────────────────────────────────────────────────────

  /** Record grade to SRS and advance to next card — self-rate buttons in flip mode advance directly. */
  const handleFlipGrade = async (grade: "again" | "hard" | "good" | "easy") => {
    await recordGrade(grade);
    onGraded(grade);
  };

  return (
    <div className="w-full">
      {/* Badge row */}
      <div className="flex items-center justify-between mb-4">
        <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${factColorCls}`}>
          {factLabel}
        </span>
        <div className="flex items-center gap-2">
          {card.source === "ai_only" && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Bot className="w-3 h-3" /> AI-generated
            </span>
          )}
          {effectiveMode !== mode && (
            <span className="text-xs text-[#8A9BB0]">(flip only)</span>
          )}
        </div>
      </div>

      {/* Card */}
      <div
        className="relative cursor-pointer mb-6"
        style={{ perspective: "1000px" }}
        onClick={() => !flipped && setFlipped(true)}
      >
        <div
          className="relative transition-transform duration-500"
          style={{
            transformStyle: "preserve-3d",
            transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
            minHeight: "240px",
          }}
        >
          {/* Front */}
          <div
            className="absolute inset-0 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center text-center"
            style={{ backfaceVisibility: "hidden" }}
          >
            <div className="text-xs text-[#8A9BB0] uppercase tracking-wider mb-4 font-medium">Prompt</div>
            <p className="text-white text-lg font-medium leading-relaxed">{card.front}</p>
            <p className="text-[#8A9BB0] text-xs mt-6">Tap to reveal answer</p>
          </div>
          {/* Back */}
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/30 rounded-2xl p-8 flex flex-col items-center justify-center text-center"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
          >
            <div className="text-xs text-[#D1A84B] uppercase tracking-wider mb-4 font-medium">Answer</div>
            <p className="text-white text-base leading-relaxed">{card.back}</p>
            {card.source === "ai_only" && (
              <p className="text-amber-400/70 text-xs mt-4 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Verify with clinical references
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Actions — self-rate buttons record SRS AND advance */}
      {flipped ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            onClick={() => handleFlipGrade("again")}
            disabled={submitting}
            className="flex flex-col items-center gap-1 py-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 font-medium transition-colors text-sm disabled:opacity-50"
          >
            <XCircle className="w-4 h-4" />
            <span>Didn't Know</span>
          </button>
          <button
            onClick={() => handleFlipGrade("hard")}
            disabled={submitting}
            className="flex flex-col items-center gap-1 py-3 rounded-xl border border-orange-500/30 bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 font-medium transition-colors text-sm disabled:opacity-50"
          >
            <span className="text-lg">😅</span>
            <span>Almost</span>
          </button>
          <button
            onClick={() => handleFlipGrade("good")}
            disabled={submitting}
            className="flex flex-col items-center gap-1 py-3 rounded-xl border border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 font-medium transition-colors text-sm disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Got It</span>
          </button>
          <button
            onClick={() => handleFlipGrade("easy")}
            disabled={submitting}
            className="flex flex-col items-center gap-1 py-3 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 font-medium transition-colors text-sm disabled:opacity-50"
          >
            <span className="text-lg">⚡</span>
            <span>Too Easy</span>
          </button>
        </div>
      ) : (
        <button
          onClick={() => setFlipped(true)}
          className="w-full py-3.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium transition-colors"
        >
          Reveal Answer
        </button>
      )}
    </div>
  );
}
