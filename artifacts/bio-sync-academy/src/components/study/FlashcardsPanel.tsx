import { useState } from "react";
import { Layers } from "lucide-react";
import FlashcardDrill from "./FlashcardDrill";
import { DECKS, CATEGORY_COLORS, type Deck } from "../../data/flashcardDecks";
import { useMaiaPageContext } from "../../contexts/MaiaContext";

export default function FlashcardsPanel() {
  const [activeDeck, setActiveDeck] = useState<Deck | null>(null);

  // Expose the current flashcard view to MAIA for "Use what I'm looking at".
  useMaiaPageContext(
    activeDeck
      ? `I'm studying the "${activeDeck.title}" flashcard deck (${activeDeck.category}, ${activeDeck.count} cards). Can you quiz me on these concepts or explain the tricky ones?`
      : "I'm browsing flashcard decks in Bio-Sync Academy. Can you help me choose a deck or study these nursing topics?"
  );

  if (activeDeck) {
    return (
      <div className="max-w-2xl mx-auto w-full">
        <FlashcardDrill deck={activeDeck} onExit={() => setActiveDeck(null)} />
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {DECKS.map(deck => {
          const catCls = CATEGORY_COLORS[deck.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]";
          return (
            <div
              key={deck.id}
              className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 hover:border-[#D1A84B]/40 transition-colors cursor-pointer group"
              onClick={() => setActiveDeck(deck)}
            >
              <div className="flex items-center justify-between mb-4">
                <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${catCls}`}>
                  {deck.category}
                </span>
                <span className="text-[#8A9BB0] text-xs">{deck.count} cards</span>
              </div>
              <div className="w-10 h-10 bg-[#1B2331] rounded-xl flex items-center justify-center mb-3">
                <Layers className="w-5 h-5 text-[#8A9BB0] group-hover:text-[#D1A84B] transition-colors" />
              </div>
              <h3 className="text-white font-bold mb-1 group-hover:text-[#D1A84B] transition-colors">
                {deck.title}
              </h3>
              <p className="text-[#8A9BB0] text-xs mb-4">
                {deck.count} flashcards · Tap to flip
              </p>
              <button className="w-full py-2 rounded-xl bg-[#D1A84B]/10 border border-[#D1A84B]/20 text-[#D1A84B] text-sm font-medium hover:bg-[#D1A84B]/20 transition-colors">
                Start Studying
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-8 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 text-center">
        <p className="text-[#8A9BB0] text-sm">
          <span className="text-white font-medium">More decks coming soon.</span>{" "}
          Upload your lecture slides to generate custom flashcard decks with AI.
        </p>
      </div>
    </div>
  );
}
