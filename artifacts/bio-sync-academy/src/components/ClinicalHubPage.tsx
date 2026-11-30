import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Download, CheckCircle2, XCircle, Lock, Unlock, Loader2, Star, ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import PageMeta from "./PageMeta";
import { api } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import {
  CHEAT_SHEET_REQUEST_FORM_URL,
  trackCheatSheetRequestClick,
} from "../lib/contact";

// ── Types ──────────────────────────────────────────────────────────────────────

export interface CheatSheet {
  emoji: string;
  title: string;
  description: string;
  filename: string;
  slug?: string;
}

export interface HubQuestion {
  id: string;
  topic: string;
  stem: string;
  options: { letter: string; text: string }[];
  correct: string;
  /** Public static explanation, used only by a hub's explicit free display mode. */
  rationale?: string;
}

/** null = skip the video section entirely */
export interface HubVideo {
  /** Provide a src URL to attempt to play; null = always show coming-soon card */
  src: string | null;
  description: string;
}

export type HubCTA =
  | { kind: "standard"; heading: string; subtext: string }
  | { kind: "medmath-link" };

/**
 * Pre-built Tailwind class strings for the hub's accent colour.
 * All strings must be static so Tailwind's purge doesn't strip them.
 */
export interface HubTheme {
  /** Classes for the badge pill in the hero */
  badgeClasses: string;
  /** e.g. "text-pink-400" — used for h1 accent span, stat numbers, bullets */
  accentText: string;
  /** Hover border class for cheat-sheet cards, e.g. "hover:border-pink-500/40" */
  cardHoverBorder: string;
  /** Full className string for the Download PDF button */
  downloadBtnClasses: string;
  /** Hover border class for unanswered question options, e.g. "hover:border-pink-500/50" */
  questionOptionHover: string;
  /** Full className string for the "Reveal Explanation" button */
  revealBtnClasses: string;
  /** e.g. "text-pink-400" — rationale header label and Unlock icon */
  rationaleAccent: string;
  /** Full className for the score-summary panel */
  scorePanelClasses: string;
  /** e.g. "text-pink-400" — score star icon and token link */
  scoreAccent: string;
}

export interface HubConfig {
  // ── Page meta ──────────────────────────────────────────────────────
  metaTitle: string;
  metaDescription: string;
  metaPath: string;

  // ── Hero / header ──────────────────────────────────────────────────
  /** Full JSX for the badge content (icon + label) */
  badge: React.ReactNode;
  headingLine1: string;
  headingAccent: string;
  headingLine2: string;
  subtitle: string;
  featureBullets: string[];

  // ── Accent theme ───────────────────────────────────────────────────
  theme: HubTheme;

  // ── Content ────────────────────────────────────────────────────────
  cheatSheets: CheatSheet[];
  /** Pass null to hide the video section */
  video: HubVideo | null;
  questions: HubQuestion[];
  featureKeyPrefix: string;
  /** Omitted by existing paid hubs. This only controls static explanation display. */
  rationaleMode?: "free";
  questionStyle?: "NCLEX";
  onCheatSheetDownload?: (sheet: CheatSheet) => void;

  // ── Score ──────────────────────────────────────────────────────────
  scorePerfectText: string;

  // ── CTA ────────────────────────────────────────────────────────────
  cta: HubCTA;
}

// ── Component ──────────────────────────────────────────────────────────────────

interface QuestionState {
  selectedLetter: string | null;
  isRevealed: boolean;
}

export default function ClinicalHubPage({ config }: { config: HubConfig }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const freeRationales = config.rationaleMode === "free";

  // ── Practice engine state ──────────────────────────────────────────
  const [questionStates, setQuestionStates] = useState<QuestionState[]>(
    config.questions.map(() => ({ selectedLetter: null, isRevealed: false })),
  );

  // Paid-content state is bound to the owner id that unlocked it.
  // If the signed-in user changes (or signs out), the state is wiped
  // immediately — the previous user's rationales are never rendered.
  const [paidState, setPaidState] = useState<{
    ownerId: string | null;
    unlocked: Record<string, boolean>;
    rationales: Record<string, string>;
  }>({ ownerId: null, unlocked: {}, rationales: {} });

  const [revealingMap, setRevealingMap] = useState<Record<string, boolean>>({});

  // Video section: try to play the video; fall back to "coming soon" on error
  const [videoAvailable, setVideoAvailable] = useState(true);

  // Render-time identity guard — ignore paid state that belongs to a different user
  const isOwner = paidState.ownerId === userId && userId !== null;
  const unlockedMap = isOwner ? paidState.unlocked : {};
  const rationalesMap = isOwner ? paidState.rationales : {};

  // Ref keeps the current userId stable for async callbacks
  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;

  const featureKey = (qId: string) => `${config.featureKeyPrefix}-${qId}`;

  // Fetch rationale text from the server (requires an active entitlement)
  const fetchRationale = async (qId: string, forUserId: string) => {
    try {
      const res = await api.credits.rationale(featureKey(qId));
      setPaidState((prev) =>
        userIdRef.current === forUserId && prev.ownerId === forUserId
          ? { ...prev, rationales: { ...prev.rationales, [qId]: res.rationale } }
          : prev,
      );
    } catch {
      // Silently ignore — rationale stays hidden if the server call fails
    }
  };

  // On identity change (mount, login, logout, account switch):
  // wipe all paid content, then re-check entitlements for the new user.
  useEffect(() => {
    setPaidState({ ownerId: userId, unlocked: {}, rationales: {} });
    setRevealingMap({});
    if (!userId || freeRationales) return;
    const forUserId = userId;
    Promise.all(
      config.questions.map((q) =>
        api.credits.entitlement(featureKey(q.id))
          .then((res) => ({ id: q.id, owned: res.owned }))
          .catch(() => ({ id: q.id, owned: false })),
      ),
    ).then((results) => {
      if (userIdRef.current !== forUserId) return;
      const map: Record<string, boolean> = {};
      results.forEach(({ id, owned }) => { if (owned) map[id] = true; });
      setPaidState((prev) =>
        prev.ownerId === forUserId ? { ...prev, unlocked: map } : prev,
      );
      results.forEach(({ id, owned }) => {
        if (owned) fetchRationale(id, forUserId);
      });
    });
  }, [userId, freeRationales]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Scoring ────────────────────────────────────────────────────────
  const answeredCount = questionStates.filter((s) => s.isRevealed).length;
  const correctCount = questionStates.filter(
    (s, i) => s.isRevealed && s.selectedLetter === config.questions[i].correct,
  ).length;
  const allAnswered = answeredCount === config.questions.length;

  // ── Handlers ───────────────────────────────────────────────────────
  const handleSelect = (qIndex: number, letter: string) => {
    setQuestionStates((prev) =>
      prev.map((s, i) =>
        i === qIndex && !s.isRevealed
          ? { selectedLetter: letter, isRevealed: true }
          : s,
      ),
    );
  };

  const handleReveal = async (qId: string) => {
    if (!userId) {
      toast.error(
        <span>
          Sign in to unlock explanations.{" "}
          <Link to="/sign-in" className="underline font-semibold">Sign in →</Link>
        </span>,
      );
      return;
    }
    const forUserId = userId;
    setRevealingMap((prev) => ({ ...prev, [qId]: true }));
    try {
      const res = await api.credits.consume(featureKey(qId));
      if (userIdRef.current !== forUserId) return;
      setPaidState((prev) =>
        prev.ownerId === forUserId
          ? { ...prev, unlocked: { ...prev.unlocked, [qId]: true } }
          : prev,
      );
      await fetchRationale(qId, forUserId);
      toast.success(res.alreadyOwned ? "Explanation restored!" : "Explanation unlocked!");
    } catch (err: any) {
      let parsed: any = null;
      try { parsed = JSON.parse(err.message); } catch {}
      if (parsed?.creditsNeeded != null) {
        toast.error(
          <span>
            Not enough credits — need {parsed.creditsNeeded} (you have{" "}
            {parsed.creditsAvailable ?? 0}).{" "}
            <Link to="/credits" className="underline font-semibold">Top up →</Link>
          </span>,
        );
      } else {
        toast.error(
          <span>
            Could not unlock explanation.{" "}
            <Link to="/credits" className="underline font-semibold">
              Check your credits →
            </Link>
          </span>,
        );
      }
    } finally {
      setRevealingMap((prev) => ({ ...prev, [qId]: false }));
    }
  };

  const { theme } = config;

  // ── Render ─────────────────────────────────────────────────────────
  return (
    <div className="w-full">
      <PageMeta
        title={config.metaTitle}
        description={config.metaDescription}
        path={config.metaPath}
      />

      {/* ── Section 1: Hero ──────────────────────────────────────────── */}
      <section className="bg-gradient-to-b from-[#0D1422] to-[#070B14] border-b border-[#1B2331]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 text-center">
          <div className={theme.badgeClasses}>
            {config.badge}
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight mb-6">
            {config.headingLine1}
            <br className="hidden sm:block" />
            <span className={theme.accentText}>{config.headingAccent}</span>{" "}
            {config.headingLine2}
          </h1>

          <p className="text-lg sm:text-xl text-[#8A9BB0] leading-relaxed max-w-2xl mx-auto mb-8">
            {config.subtitle}
          </p>

          <ul className="inline-flex flex-col items-start gap-2 text-sm text-[#8A9BB0] mb-10 text-left">
            {config.featureBullets.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${theme.accentText}`} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-2 gap-4 max-w-xs mx-auto">
            {[
              { val: String(config.cheatSheets.length), label: "Cheat sheets" },
              { val: String(config.questions.length), label: `${config.questionStyle ?? "NGN"} questions` },
            ].map((s) => (
              <div key={s.label} className="bg-[#0D1422] border border-[#1B2331] rounded-xl py-4 px-2">
                <div className={`text-2xl font-bold ${theme.accentText}`}>{s.val}</div>
                <div className="text-xs text-[#8A9BB0] mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-20">

        {/* ── Section 2: Cheat Sheet Library ───────────────────────── */}
        <section>
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">📚 Cheat Sheet Library</h2>
            <p className="text-[#8A9BB0]">Download any sheet as a PDF — print it, save it, or study it on the go.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {config.cheatSheets.map((sheet) => (
              <div
                key={sheet.filename}
                className={`bg-[#0D1422] border border-[#1B2331] ${theme.cardHoverBorder} rounded-2xl p-6 flex flex-col gap-4 transition-colors`}
              >
                <div className="text-4xl">{sheet.emoji}</div>
                <div>
                  <h3 className="text-white font-bold text-base mb-1">{sheet.title}</h3>
                  <p className="text-[#8A9BB0] text-sm leading-relaxed">{sheet.description}</p>
                </div>
                <a
                  href={`/cheatsheets/${sheet.filename}`}
                  download
                  onClick={() => config.onCheatSheetDownload?.(sheet)}
                  className={theme.downloadBtnClasses}
                >
                  <Download className="w-4 h-4" />
                  Download PDF
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* ── Section 3: Video Micro-Lecture (optional) ─────────────── */}
        {config.video !== null && (
          <section>
            <div className="mb-6">
              <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">🎥 Video Micro-Lecture</h2>
              <p className="text-[#8A9BB0]">{config.video.description}</p>
            </div>

            <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden">
              {config.video.src && videoAvailable ? (
                <div className="relative w-full" style={{ paddingBottom: "56.25%" }}>
                  <video
                    src={config.video.src}
                    controls
                    playsInline
                    preload="metadata"
                    className="absolute inset-0 w-full h-full object-contain bg-black"
                    onError={() => setVideoAvailable(false)}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 py-16 px-8 text-center">
                  <div className="text-5xl mb-2">🎬</div>
                  <p className="text-white font-semibold text-base">Video Coming Soon</p>
                  <p className="text-[#8A9BB0] text-sm max-w-sm">
                    The lecture video is being produced. In the meantime, use the cheat sheets above for your review.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ── Section 4: NGN Practice Engine ────────────────────────── */}
        <section>
          <div className="mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">🧪 {config.questionStyle ?? "NGN"} Practice Questions</h2>
            <p className="text-[#8A9BB0]">
              {freeRationales
                ? "One clinical question per cheat sheet — answer each question to see its full rationale free. No credits required."
                : "One clinical question per cheat-sheet topic — answer each question, then reveal its full rationale for 1 token."}
            </p>
          </div>

          <div className="space-y-6">
            {config.questions.map((q, qi) => {
              const state = questionStates[qi];
              const isAnswered = state.isRevealed;
              const isCorrect = state.selectedLetter === q.correct;
              const isUnlocked = freeRationales || unlockedMap[q.id] === true;
              const rationaleText = freeRationales ? q.rationale : rationalesMap[q.id];
              const isRevealing = revealingMap[q.id] === true;

              return (
                <div
                  key={q.id}
                  className={`bg-[#0D1422] border rounded-2xl p-6 transition-colors ${
                    isAnswered
                      ? isCorrect
                        ? "border-green-500/40"
                        : "border-red-500/30"
                      : "border-[#1B2331]"
                  }`}
                >
                  {/* Question header */}
                  <div className="flex items-center gap-2 mb-4">
                    <span className="text-xs font-bold text-[#8A9BB0] uppercase tracking-wider bg-[#1B2331] px-2.5 py-1 rounded-full">
                      {q.topic}
                    </span>
                    <span className="text-xs text-[#8A9BB0]">Question {qi + 1}</span>
                    {isAnswered && (
                      <span className="ml-auto">
                        {isCorrect
                          ? <CheckCircle2 className="w-5 h-5 text-green-500" />
                          : <XCircle className="w-5 h-5 text-red-500" />}
                      </span>
                    )}
                  </div>

                  {/* Stem */}
                  <p className="text-white text-sm sm:text-base leading-relaxed mb-5">{q.stem}</p>

                  {/* Options */}
                  <div className="space-y-3">
                    {q.options.map((opt) => {
                      const isSelected = state.selectedLetter === opt.letter;
                      const isCorrectOpt = opt.letter === q.correct;

                      let cls = "w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-4 ";
                      if (!isAnswered) {
                        cls += `border-[#1B2331] bg-[#070B14] text-[#8A9BB0] ${theme.questionOptionHover} hover:text-white cursor-pointer`;
                      } else if (isCorrectOpt) {
                        cls += "border-green-500/60 bg-green-500/10 text-green-300";
                      } else if (isSelected && !isCorrectOpt) {
                        cls += "border-red-500/60 bg-red-500/10 text-red-300";
                      } else {
                        cls += "border-[#1B2331] bg-[#070B14]/50 text-[#8A9BB0]/60 opacity-60";
                      }

                      return (
                        <button
                          key={opt.letter}
                          disabled={isAnswered}
                          onClick={() => handleSelect(qi, opt.letter)}
                          className={cls}
                        >
                          <span className="w-7 h-7 rounded-full border border-current flex items-center justify-center text-xs font-bold shrink-0">
                            {opt.letter}
                          </span>
                          <span className="flex-1 text-sm leading-snug">{opt.text}</span>
                          {isAnswered && isCorrectOpt && <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />}
                          {isAnswered && isSelected && !isCorrectOpt && <XCircle className="w-5 h-5 text-red-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Rationale / reveal */}
                  {isAnswered && (
                    isUnlocked ? (
                      <div className="mt-5 bg-[#1B2331]/60 border border-[#1B2331] rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Unlock className={`w-3.5 h-3.5 ${theme.rationaleAccent}`} />
                          <p className={`text-xs font-bold uppercase tracking-wider ${theme.rationaleAccent}`}>
                            Full Rationale
                          </p>
                        </div>
                        {rationaleText ? (
                          <p className="text-[#8A9BB0] text-sm leading-relaxed">{rationaleText}</p>
                        ) : (
                          <div className="flex items-center gap-2 text-[#8A9BB0] text-sm">
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            Loading explanation…
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-5">
                        <button
                          onClick={() => handleReveal(q.id)}
                          disabled={isRevealing}
                          className={theme.revealBtnClasses}
                        >
                          {isRevealing ? (
                            <><Loader2 className="w-4 h-4 animate-spin" /> Unlocking…</>
                          ) : (
                            <><Lock className="w-4 h-4" /> Reveal Explanation (1 Token)</>
                          )}
                        </button>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {/* Score summary */}
          {allAnswered && (
            <div className={`mt-8 ${theme.scorePanelClasses} rounded-2xl p-8 text-center`}>
              <div className="flex justify-center mb-3">
                <Star className={`w-10 h-10 ${theme.scoreAccent}`} />
              </div>
              <h3 className="text-white text-2xl font-bold mb-1">
                You scored {correctCount} / {config.questions.length}
              </h3>
              <p className="text-[#8A9BB0] text-sm mb-4">
                {correctCount === config.questions.length
                  ? config.scorePerfectText
                  : correctCount >= Math.ceil(config.questions.length * 0.67)
                  ? "Strong performance — review the topics you missed."
                  : "Good effort — revisit the cheat sheets and try again."}
              </p>
              {freeRationales ? (
                <p className="text-[#8A9BB0] text-xs">
                  Rationales are shown free after each answer. No credits required.
                </p>
              ) : <p className="text-[#8A9BB0] text-xs">
                Each full rationale costs{" "}
                <span className={`font-semibold ${theme.scoreAccent}`}>1 token</span>. Click "Reveal
                Explanation" beneath any question to unlock it individually.{" "}
                <Link to="/credits" className={`hover:underline ${theme.scoreAccent}`}>
                  Check your balance →
                </Link>
              </p>}
            </div>
          )}
        </section>

        {/* ── CTA ──────────────────────────────────────────────────── */}
        {config.cta.kind === "standard" ? (
          <section className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-bold text-white mb-1">{config.cta.heading}</h2>
              <p className="text-[#8A9BB0] text-sm">{config.cta.subtext}</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                to="/nclex"
                className="inline-flex items-center justify-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-6 py-3 rounded-full font-semibold text-sm transition-colors whitespace-nowrap"
              >
                Practice NCLEX Questions <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/maia"
                className="inline-flex items-center justify-center gap-2 border border-[#1B2331] hover:border-[#8A9BB0]/40 text-[#8A9BB0] hover:text-white px-6 py-3 rounded-full font-semibold text-sm transition-colors whitespace-nowrap"
              >
                Ask MAIA
              </Link>
            </div>
          </section>
        ) : (
          /* Med Math special CTA — links to the adaptive drill page */
          <Link
            to="/medmathquestions"
            className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#0D1422] border border-amber-400/30 hover:border-amber-400/60 rounded-2xl px-8 py-6 transition-all group"
          >
            <div className="flex items-center gap-4">
              <span className="text-4xl">🧮</span>
              <div>
                <p className="text-white font-bold text-lg group-hover:text-amber-300 transition-colors">
                  Medical Math Practice Questions
                </p>
                <p className="text-[#8A9BB0] text-sm mt-0.5">
                  Adaptive med-math drills — weight-based dosing, IV rates, unit conversions, and more.
                </p>
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-2 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 group-hover:border-amber-400/60 text-amber-400 group-hover:text-amber-300 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap">
              Start Practice →
            </span>
          </Link>
        )}

        <section className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-xl font-bold text-white mb-1">
              Request a cheat sheet — tell us what you want next
            </h2>
          </div>
          <a
            href={CHEAT_SHEET_REQUEST_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackCheatSheetRequestClick("hub")}
            className={theme.downloadBtnClasses}
          >
            Request a cheat sheet <ArrowRight className="w-4 h-4" />
          </a>
        </section>

      </div>
    </div>
  );
}
