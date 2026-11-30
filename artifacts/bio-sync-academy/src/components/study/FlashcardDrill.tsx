import { useState } from "react";
import { ChevronLeft, RotateCcw, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../lib/api";
import { useAuth } from "../../contexts/AuthContext";
import type { Deck } from "../../data/flashcardDecks";

/**
 * Self-contained flip-through flashcard drill for a single deck. Used both on the
 * dedicated Flashcards page and inline inside the Pathway player so decks can be
 * surfaced within a lesson without a separate nav destination.
 */
export default function FlashcardDrill({ deck, onExit }: { deck: Deck; onExit: () => void }) {
  const { isAuthenticated } = useAuth();
  const [currentCard, setCurrentCard] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<number>>(new Set());
  const [grading, setGrading] = useState(false);

  const card = deck.cards[currentCard];
  const progress = (currentCard / deck.cards.length) * 100;

  const submitGrade = async (grade: "again" | "hard" | "good" | "easy") => {
    if (grading || !isAuthenticated) return;
    setGrading(true);
    try {
      await api.review.grade({
        kind: "flashcard",
        refId: `${deck.id}_${currentCard}`,
        grade,
        front: card.front,
        back: card.back,
        sourceLabel: deck.title,
      });
    } catch {
      // silently skip — local study flow should not be blocked by SRS sync issues
    } finally {
      setGrading(false);
    }
  };

  const nextCard = () => {
    setFlipped(false);
    if (currentCard < deck.cards.length - 1) {
      setTimeout(() => setCurrentCard(c => c + 1), 150);
    } else {
      toast.success(`Deck complete! ${known.size + 1}/${deck.cards.length} marked as known.`);
      onExit();
    }
  };

  const handleKnow = () => {
    setKnown(prev => new Set([...prev, currentCard]));
    submitGrade("good");
    nextCard();
  };

  const handleStudyMore = () => {
    submitGrade("again");
    nextCard();
  };

  const resetDeck = () => {
    setCurrentCard(0);
    setFlipped(false);
    setKnown(new Set());
  };

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={onExit}
          className="flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm"
        >
          <ChevronLeft className="w-4 h-4" /> All Decks
        </button>
        <div className="text-[#8A9BB0] text-sm">
          {currentCard + 1} / {deck.cards.length}
        </div>
        <button onClick={resetDeck} className="flex items-center gap-1.5 text-[#8A9BB0] hover:text-white transition-colors text-sm">
          <RotateCcw className="w-3.5 h-3.5" /> Restart
        </button>
      </div>

      <h2 className="text-white font-bold text-lg mb-1">{deck.title}</h2>

      {/* Progress bar */}
      <div className="w-full bg-[#1B2331] rounded-full h-2 mb-6 overflow-hidden">
        <div className="bg-[#D1A84B] h-full rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
      </div>

      {/* Card */}
      <div
        className="relative cursor-pointer mb-6"
        style={{ perspective: "1000px" }}
        onClick={() => setFlipped(f => !f)}
      >
        <div
          className="relative transition-transform duration-500"
          style={{
            transformStyle: "preserve-3d",
            transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
            minHeight: "260px",
          }}
        >
          {/* Front */}
          <div
            className="absolute inset-0 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col items-center justify-center text-center"
            style={{ backfaceVisibility: "hidden" }}
          >
            <div className="text-xs text-[#8A9BB0] uppercase tracking-wider mb-4 font-medium">Question</div>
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
          </div>
        </div>
      </div>

      {/* Actions */}
      {flipped ? (
        <div className="flex gap-3">
          <button
            onClick={handleStudyMore}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 font-medium transition-colors"
          >
            <XCircle className="w-5 h-5" /> Study More
          </button>
          <button
            onClick={handleKnow}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 font-medium transition-colors"
          >
            <CheckCircle2 className="w-5 h-5" /> Got It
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
