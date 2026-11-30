import { useState, useCallback } from "react";
import {
  Search, Pill, Zap, ChevronRight, Loader2, AlertCircle,
  RotateCcw, CheckCircle2, Sliders, Bot, Sparkles,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, type DrugFactCard } from "../../lib/api";
import { useMaiaPageContext } from "../../contexts/MaiaContext";
import DrugDrillCard from "./DrugDrillCard";

// ─── Types ────────────────────────────────────────────────────────────────────

type DrillMode = "flip" | "quiz";
type FocusPreset = "nclex" | "recognition" | "safety" | "custom";

const FOCUS_PRESETS: Record<FocusPreset, { label: string; factTypes: string[]; description: string }> = {
  nclex: {
    label: "NCLEX Essentials",
    factTypes: ["mechanism", "nursing", "safety"],
    description: "Mechanism, nursing considerations & safety",
  },
  recognition: {
    label: "Recognition Drill",
    factTypes: ["recognition"],
    description: "Generic ↔ brand names & suffix patterns",
  },
  safety: {
    label: "Safety Focus",
    factTypes: ["safety", "side_effects"],
    description: "High-alert warnings & adverse effects",
  },
  custom: {
    label: "Customize",
    factTypes: [],
    description: "Pick individual fact types",
  },
};

const ALL_FACT_TYPES = [
  { value: "mechanism", label: "Mechanism of Action" },
  { value: "side_effects", label: "Side Effects" },
  { value: "nursing", label: "Nursing Considerations" },
  { value: "safety", label: "Safety / Warnings" },
  { value: "recognition", label: "Recognition" },
];

const DRUG_CLASSES = [
  "Beta Blockers",
  "ACE Inhibitors",
  "Diuretics",
  "Anticoagulants",
  "High-Alert Meds",
  "Antidotes",
  "Opioids",
  "Antibiotics",
];

// Maps drug class filter to a search term for the FDA API
const CLASS_SEARCH: Record<string, string> = {
  "Beta Blockers": "metoprolol atenolol propranolol carvedilol",
  "ACE Inhibitors": "lisinopril enalapril captopril ramipril",
  "Diuretics": "furosemide hydrochlorothiazide spironolactone",
  "Anticoagulants": "warfarin heparin enoxaparin rivaroxaban",
  "High-Alert Meds": "insulin digoxin morphine vancomycin",
  "Antidotes": "naloxone flumazenil protamine",
  "Opioids": "morphine fentanyl oxycodone hydromorphone",
  "Antibiotics": "vancomycin amoxicillin ciprofloxacin ceftriaxone",
};

interface DrugEntry {
  id: string;
  genericName: string;
  brandNames: string[];
  drugClass: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function DrugStudyTab() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeClass, setActiveClass] = useState<string | null>(null);
  const [selectedDrug, setSelectedDrug] = useState<DrugEntry | null>(null);
  const [smartSession, setSmartSession] = useState(false);

  // Session state
  // sessionCardsAll is the full unfiltered card list for the current drug/session.
  // sessionCards is the derived filtered view (by focus preset). Keeping them separate
  // ensures that switching presets mid-session is reversible — we always re-filter from
  // the full source rather than destructively discarding cards.
  const [sessionCardsAll, setSessionCardsAll] = useState<DrugFactCard[]>([]);
  const [sessionCards, setSessionCards] = useState<DrugFactCard[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [drillMode, setDrillMode] = useState<DrillMode>("flip");
  const [focusPreset, setFocusPreset] = useState<FocusPreset>("nclex");
  const [customFactTypes, setCustomFactTypes] = useState<string[]>(["mechanism", "nursing", "safety"]);
  const [showCustomize, setShowCustomize] = useState(false);

  // Card loading
  const [loadingCards, setLoadingCards] = useState(false);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [thinData, setThinData] = useState(false);
  const [aiOnlyDisclaimer, setAiOnlyDisclaimer] = useState(false);

  // Register MAIA context
  useMaiaPageContext(
    selectedDrug
      ? `I'm studying drug facts for ${selectedDrug.genericName} (${selectedDrug.drugClass}) in Bio-Sync Academy. The active focus is ${FOCUS_PRESETS[focusPreset].label}. Can you quiz me or explain any of these concepts?`
      : smartSession
      ? "I'm doing a Smart Session drug drill in Bio-Sync Academy, reviewing my weakest drug facts."
      : "I'm browsing the drug memorization section in Bio-Sync Academy. Can you help me learn drug facts or suggest what to study?"
  );

  // Drug search query
  const searchKey = searchQuery.trim() || (activeClass ? CLASS_SEARCH[activeClass] || activeClass : "");
  const { data: drugsData, isLoading: drugsLoading } = useQuery<DrugEntry[]>({
    queryKey: ["drugs", searchKey],
    queryFn: () => api.drugs.list(searchKey || undefined),
    staleTime: 5 * 60_000,
  });
  const drugs = drugsData ?? [];

  // Smart session
  const { data: smartData, isLoading: smartLoading, refetch: refetchSmart } = useQuery({
    queryKey: ["drug-facts-smart-session"],
    queryFn: () => api.drugFacts.smartSession(),
    enabled: false,
    staleTime: 60_000,
  });

  const getActiveFactTypes = (): string[] => {
    if (focusPreset === "custom") return customFactTypes;
    return FOCUS_PRESETS[focusPreset].factTypes;
  };

  const filterCardsByFocus = (cards: DrugFactCard[]): DrugFactCard[] => {
    const types = getActiveFactTypes();
    if (types.length === 0) return cards;
    return cards.filter(c => types.includes(c.factType));
  };

  /** Apply focus filter to a card list; returns full list when no types selected. */
  const applyFilter = (cards: DrugFactCard[], preset: FocusPreset, custom: string[]): DrugFactCard[] => {
    const types = preset === "custom" ? custom : FOCUS_PRESETS[preset].factTypes;
    if (types.length === 0) return cards;
    const filtered = cards.filter(c => types.includes(c.factType));
    return filtered.length > 0 ? filtered : cards; // fallback to full set if filter produces nothing
  };

  /** Store all fetched cards and derive the filtered view. */
  const setAllCards = (all: DrugFactCard[], preset = focusPreset, custom = customFactTypes) => {
    setSessionCardsAll(all);
    setSessionCards(applyFilter(all, preset, custom));
    setSessionIndex(0);
    setSessionDone(false);
  };

  const startDrugSession = useCallback(async (drug: DrugEntry) => {
    setSelectedDrug(drug);
    setSmartSession(false);
    setLoadingCards(true);
    setCardsError(null);
    setThinData(false);
    setAiOnlyDisclaimer(false);
    setSessionDone(false);
    setSessionIndex(0);

    try {
      const result = await api.drugFacts.get(drug.id);
      setThinData(result.thinData);
      setAllCards(result.cards);
    } catch (err: any) {
      const msg = err?.message || "Failed to load drug facts";
      if (msg.includes("not found") || msg.includes("404")) {
        setCardsError("no_fda");
      } else {
        setCardsError(msg);
      }
    } finally {
      setLoadingCards(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally omit focusPreset/customFactTypes — applyFocusPreset handles re-filter

  const generateAiOnly = async () => {
    if (!selectedDrug) return;
    setLoadingCards(true);
    setCardsError(null);
    try {
      const result = await api.drugFacts.generateAiOnly(selectedDrug.genericName);
      setAiOnlyDisclaimer(result.disclaimer);
      setAllCards(result.cards);
    } catch (err: any) {
      setCardsError(err?.message || "AI generation failed");
    } finally {
      setLoadingCards(false);
    }
  };

  const startSmartSession = async () => {
    setSmartSession(true);
    setSelectedDrug(null);
    setLoadingCards(true);
    setCardsError(null);
    setSessionDone(false);
    setSessionIndex(0);

    try {
      const result = await refetchSmart();
      const data = result.data;
      if (!data) throw new Error("Could not load smart session");
      if (data.cards.length > 0) {
        setAllCards(data.cards);
      } else {
        // No cached cards — seed from Top 50 by generating for the first drug on the list
        if (data.seedDrugs && data.seedDrugs.length > 0) {
          const seedResult = await api.drugFacts.generateAiOnly(data.seedDrugs[0]);
          setAllCards(seedResult.cards);
        } else {
          setCardsError("No drug facts available yet. Browse and select a drug to get started.");
        }
      }
    } catch (err: any) {
      setCardsError(err?.message || "Could not load smart session");
    } finally {
      setLoadingCards(false);
    }
  };

  const handleCardGraded = (_grade: "again" | "hard" | "good" | "easy") => {
    if (sessionIndex + 1 >= sessionCards.length) {
      setSessionDone(true);
    } else {
      setSessionIndex(i => i + 1);
    }
  };

  const restartSession = () => {
    setSessionIndex(0);
    setSessionDone(false);
  };

  const applyFocusPreset = (preset: FocusPreset) => {
    setFocusPreset(preset);
    setShowCustomize(preset === "custom");
    // Re-filter from the unfiltered source list — fully reversible
    if (sessionCardsAll.length > 0) {
      const filtered = applyFilter(sessionCardsAll, preset, customFactTypes);
      setSessionCards(filtered);
      setSessionIndex(0);
      setSessionDone(false);
    }
  };

  const progress = sessionCards.length > 0 ? ((sessionIndex) / sessionCards.length) * 100 : 0;
  const inSession = (selectedDrug || smartSession) && !loadingCards && !cardsError && sessionCards.length > 0;

  return (
    <div className="flex flex-col lg:flex-row gap-6 min-h-[500px]">
      {/* ── Left panel: Drug Browser ─────────────────────────────────────── */}
      <div className="lg:w-80 xl:w-96 shrink-0 flex flex-col gap-4">
        {/* Smart Session card */}
        <div className="bg-gradient-to-br from-[#D1A84B]/15 to-[#0D1422] border border-[#D1A84B]/30 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Zap className="w-4 h-4 text-[#D1A84B]" />
            <h3 className="text-white font-bold text-sm">Smart Session</h3>
          </div>
          <p className="text-[#8A9BB0] text-xs mb-3">
            Study your weakest drug facts, ranked by SRS history. Seeds from NCLEX Top 50 on first use.
          </p>
          <button
            onClick={startSmartSession}
            disabled={smartLoading || loadingCards}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {smartLoading || (smartSession && loadingCards) ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
            Start Smart Session
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A9BB0]" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => { setSearchQuery(e.target.value); setActiveClass(null); }}
            placeholder="Search drugs…"
            className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl pl-9 pr-4 py-2.5 text-white text-sm placeholder:text-[#4A5568] focus:outline-none focus:border-[#D1A84B]/40"
          />
        </div>

        {/* Class filter chips */}
        <div className="flex flex-wrap gap-2">
          {DRUG_CLASSES.map(cls => (
            <button
              key={cls}
              onClick={() => {
                setActiveClass(activeClass === cls ? null : cls);
                setSearchQuery("");
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                activeClass === cls
                  ? "bg-[#D1A84B] text-white"
                  : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/30"
              }`}
            >
              {cls}
            </button>
          ))}
        </div>

        {/* Drug list */}
        <div className="flex flex-col gap-2 overflow-y-auto max-h-[500px] pr-1">
          {drugsLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 text-[#D1A84B] animate-spin" />
            </div>
          )}

          {!drugsLoading && drugs.map(drug => (
            <button
              key={drug.id}
              onClick={() => startDrugSession(drug)}
              className={`w-full text-left px-4 py-3 rounded-xl border transition-all group ${
                selectedDrug?.id === drug.id && !smartSession
                  ? "bg-[#D1A84B]/15 border-[#D1A84B]/40 text-white"
                  : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0] hover:border-[#8A9BB0]/30 hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2 mb-0.5">
                <Pill className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold text-sm capitalize">{drug.genericName}</span>
              </div>
              {drug.drugClass && (
                <p className="text-xs text-[#4A5568] group-hover:text-[#8A9BB0] transition-colors pl-5 truncate">
                  {drug.drugClass}
                </p>
              )}
            </button>
          ))}

          {!drugsLoading && drugs.length === 0 && searchQuery && (
            <div className="text-center py-6 text-[#8A9BB0] text-sm">
              <p className="mb-2">No results for "{searchQuery}"</p>
              <p className="text-xs">Try a different spelling or browse by class.</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Right panel: Session Area ─────────────────────────────────────── */}
      <div className="flex-1 min-w-0">
        {/* No drug selected */}
        {!selectedDrug && !smartSession && (
          <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-center">
            <Pill className="w-12 h-12 text-[#1B2331] mb-4" />
            <h3 className="text-white font-bold mb-2">Select a drug to start studying</h3>
            <p className="text-[#8A9BB0] text-sm max-w-sm">
              Browse or search for a drug on the left, then drill its key facts using Flashcard Flip or Quiz mode.
            </p>
          </div>
        )}

        {/* Loading cards */}
        {(selectedDrug || smartSession) && loadingCards && (
          <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-center">
            <Loader2 className="w-8 h-8 text-[#D1A84B] animate-spin mb-4" />
            <p className="text-white font-semibold mb-1">Preparing your study cards…</p>
            <p className="text-[#8A9BB0] text-sm">
              {selectedDrug ? `Fetching FDA data and generating cards for ${selectedDrug.genericName}` : "Loading smart session…"}
            </p>
          </div>
        )}

        {/* Error: no FDA data */}
        {(selectedDrug || smartSession) && !loadingCards && cardsError === "no_fda" && (
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 text-center">
            <AlertCircle className="w-10 h-10 text-amber-400 mx-auto mb-4" />
            <h3 className="text-white font-bold mb-2">Not found in FDA database</h3>
            <p className="text-[#8A9BB0] text-sm mb-6 max-w-sm mx-auto">
              This drug doesn't have label data in the FDA system. You can generate AI-based study cards instead — please verify the content with clinical references.
            </p>
            <button
              onClick={generateAiOnly}
              disabled={loadingCards}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-amber-600/20 border border-amber-500/40 text-amber-400 hover:bg-amber-600/30 text-sm font-medium transition-colors"
            >
              <Bot className="w-4 h-4" />
              Generate with AI (disclaimer)
            </button>
          </div>
        )}

        {/* Generic error */}
        {(selectedDrug || smartSession) && !loadingCards && cardsError && cardsError !== "no_fda" && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-center">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-3" />
            <p className="text-red-300 font-medium mb-2">Could not load drug facts</p>
            <p className="text-red-300/70 text-sm mb-4">{cardsError}</p>
            <button
              onClick={() => { setCardsError(null); if (selectedDrug) startDrugSession(selectedDrug); }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600/20 border border-red-500/30 text-red-400 hover:bg-red-600/30 text-sm transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Session Area */}
        {inSession && (
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
            {/* Session header */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-white font-bold capitalize">
                  {smartSession ? "Smart Session" : selectedDrug?.genericName}
                </h3>
                {selectedDrug && (
                  <p className="text-[#8A9BB0] text-xs">{selectedDrug.drugClass}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {aiOnlyDisclaimer && (
                  <span className="flex items-center gap-1 px-2 py-1 rounded-full text-xs border border-amber-500/30 bg-amber-500/10 text-amber-400">
                    <Bot className="w-3 h-3" /> AI-generated
                  </span>
                )}
                {thinData && !aiOnlyDisclaimer && (
                  <span className="flex items-center gap-1 px-2 py-1 rounded-full text-xs border border-amber-500/30 bg-amber-500/10 text-amber-400">
                    <Sparkles className="w-3 h-3" /> Thin FDA data
                  </span>
                )}
              </div>
            </div>

            {/* Focus presets */}
            <div className="flex flex-wrap gap-2 mb-4">
              {(Object.entries(FOCUS_PRESETS) as [FocusPreset, typeof FOCUS_PRESETS[FocusPreset]][]).map(([key, preset]) => (
                <button
                  key={key}
                  onClick={() => applyFocusPreset(key)}
                  title={preset.description}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    focusPreset === key
                      ? "bg-[#D1A84B] text-white"
                      : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white"
                  }`}
                >
                  {key === "custom" && <Sliders className="w-3 h-3 inline mr-1" />}
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Custom fact type checkboxes */}
            {showCustomize && (
              <div className="flex flex-wrap gap-2 mb-4 p-3 bg-[#070B14] rounded-xl border border-[#1B2331]">
                {ALL_FACT_TYPES.map(ft => (
                  <label key={ft.value} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customFactTypes.includes(ft.value)}
                      onChange={e => {
                        const next = e.target.checked
                          ? [...customFactTypes, ft.value]
                          : customFactTypes.filter(t => t !== ft.value);
                        setCustomFactTypes(next);
                        // Re-filter from the unfiltered source when custom types change
                        if (sessionCardsAll.length > 0) {
                          const filtered = applyFilter(sessionCardsAll, "custom", next);
                          setSessionCards(filtered);
                          setSessionIndex(0);
                          setSessionDone(false);
                        }
                      }}
                      className="w-3.5 h-3.5 rounded accent-[#D1A84B]"
                    />
                    <span className="text-xs text-[#8A9BB0]">{ft.label}</span>
                  </label>
                ))}
              </div>
            )}

            {/* Mode toggle + progress */}
            <div className="flex items-center justify-between mb-5">
              <div className="inline-flex items-center bg-[#070B14] border border-[#1B2331] rounded-xl p-1">
                <button
                  onClick={() => setDrillMode("flip")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    drillMode === "flip" ? "bg-[#D1A84B] text-white" : "text-[#8A9BB0] hover:text-white"
                  }`}
                >
                  Flashcard Flip
                </button>
                <button
                  onClick={() => setDrillMode("quiz")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    drillMode === "quiz" ? "bg-[#D1A84B] text-white" : "text-[#8A9BB0] hover:text-white"
                  }`}
                >
                  Quiz
                </button>
              </div>
              <span className="text-[#8A9BB0] text-sm">
                {sessionIndex + 1} / {sessionCards.length}
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-[#1B2331] rounded-full h-2 mb-6 overflow-hidden">
              <div
                className="bg-[#D1A84B] h-full rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Done state */}
            {sessionDone ? (
              <div className="text-center py-10">
                <CheckCircle2 className="w-12 h-12 text-green-400 mx-auto mb-4" />
                <h3 className="text-white font-bold text-xl mb-2">Session Complete!</h3>
                <p className="text-[#8A9BB0] text-sm mb-6">
                  You reviewed {sessionCards.length} cards. Progress has been saved to your review queue.
                </p>
                <div className="flex gap-3 justify-center">
                  <button
                    onClick={restartSession}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#1B2331] text-[#8A9BB0] hover:text-white text-sm font-medium transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" /> Restart
                  </button>
                  <button
                    onClick={startSmartSession}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white text-sm font-semibold transition-colors"
                  >
                    <Zap className="w-4 h-4" /> Smart Session
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              // key remounts DrugDrillCard on every card change, resetting flipped/selected/pendingGrade
              <DrugDrillCard
                key={sessionCards[sessionIndex].id}
                card={sessionCards[sessionIndex]}
                mode={drillMode}
                cardIndex={sessionIndex}
                totalCards={sessionCards.length}
                onGraded={handleCardGraded}
              />
            )}
          </div>
        )}

        {/* Empty session for smart — no cards yet */}
        {smartSession && !loadingCards && !cardsError && sessionCards.length === 0 && (
          <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 text-center">
            <Zap className="w-10 h-10 text-[#D1A84B] mx-auto mb-4 opacity-60" />
            <h3 className="text-white font-bold mb-2">No drug facts yet</h3>
            <p className="text-[#8A9BB0] text-sm mb-4 max-w-sm mx-auto">
              Select a drug from the left to generate your first study cards. Once you've studied a few, Smart Session will surface your weakest ones.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
