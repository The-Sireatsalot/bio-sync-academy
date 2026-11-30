import { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import {
  Activity, Send, Loader2, X, Maximize2, Eye, Brain, BookOpen, User, Sparkles, RotateCcw,
} from "lucide-react";
import { useMaia } from "../../contexts/MaiaContext";
import MaiaMessageRenderer from "./MaiaMessageRenderer";
import StudyCoachPanel from "./StudyCoachPanel";

/** Show the "MAIA isn't responding" banner after streaming runs this long. */
export const STUCK_STREAM_MS = 30_000;

/** Returns true when isStreaming has been continuously true for > STUCK_STREAM_MS. */
export function useStuckStreaming(isStreaming: boolean): boolean {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!isStreaming) {
      setStuck(false);
      return;
    }
    const t = setTimeout(() => setStuck(true), STUCK_STREAM_MS);
    return () => clearTimeout(t);
  }, [isStreaming]);
  return stuck;
}

const QUICK_STARTERS = [
  "Quiz me on beta-blockers",
  "Explain heart failure simply",
  "Signs of digoxin toxicity?",
];

export default function MaiaFloatingWindow() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    messages, isStreaming, studyMode, setStudyMode, send, resetConversation,
    open, setOpen, toggle, pageContext, clearError, learningState, updateLearningState,
    isIllustrationPending, requestIllustration, cancelIllustration, retryIllustration,
    closeFloatingSession, selectedConversationId,
  } = useMaia();
  const stuckStreaming = useStuckStreaming(isStreaming);

  const [input, setInput] = useState("");
  const messagesPanelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasOpenRef = useRef(false);

  // On the full MAIA page the dedicated UI is the chat, so hide the popup there
  // (the bubble stays available to toggle from anywhere else).
  const onMaiaPage = location.pathname.replace(/\/$/, "").endsWith("/maia");

  useEffect(() => {
    if (open && !wasOpenRef.current && !onMaiaPage && selectedConversationId) resetConversation();
    wasOpenRef.current = open;
  }, [onMaiaPage, open, resetConversation, selectedConversationId]);

  useEffect(() => {
    if (open) {
      const panel = messagesPanelRef.current;
      if (panel) {
        if (typeof panel.scrollTo === "function") panel.scrollTo({ top: panel.scrollHeight, behavior: "smooth" });
        else panel.scrollTop = panel.scrollHeight;
      }
      inputRef.current?.focus();
    }
  }, [messages, open]);

  const handleSend = () => {
    if (!input.trim() || isStreaming) return;
    send(input);
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const useThisPage = () => {
    if (!pageContext) return;
    setInput(prev => (prev.trim() ? prev : pageContext));
    inputRef.current?.focus();
  };

  const expand = () => {
    // Carry context into the full page so the session continues seamlessly: prefer the
    // unsent draft (which may already hold captured page context via "Use what I'm looking
    // at"), otherwise fall back to the current page context if one is available.
    const carry = input.trim() || pageContext || "";
    setOpen(false);
    navigate(carry ? `/maia?context=${encodeURIComponent(carry)}` : "/maia");
  };

  return (
    <>
      {/* Popup window */}
      {open && !onMaiaPage && (
        <div className="fixed bottom-24 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[400px] max-w-[400px] h-[560px] max-h-[calc(100vh-8rem)] bg-[#0D1422] border border-[#1B2331] rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.5)] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#1B2331] bg-[#070B14]/60">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-purple-600 flex items-center justify-center">
                <Activity className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="leading-tight">
                <div className="text-white font-semibold text-sm">MAIA</div>
                <div className="text-[10px] text-purple-300">AI Tutor · Quick chat</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={expand}
                title="Open full MAIA page"
                className="p-1.5 rounded-lg text-[#8A9BB0] hover:text-white hover:bg-[#1B2331] transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                onClick={closeFloatingSession}
                title="Close"
                className="p-1.5 rounded-lg text-[#8A9BB0] hover:text-white hover:bg-[#1B2331] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mode toggle */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-[#1B2331]">
            <button
              onClick={() => setStudyMode(false)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                !studyMode ? "bg-[#D1A84B] text-white" : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              <Brain className="w-3 h-3" /> General
            </button>
            <button
              onClick={() => setStudyMode(true)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                studyMode ? "bg-purple-600 text-white" : "text-[#8A9BB0] hover:text-white"
              }`}
            >
              <BookOpen className="w-3 h-3" /> Study Mode
            </button>
          </div>
          <div className="px-3 pt-3">
            <StudyCoachPanel compact />
          </div>

          {/* Messages */}
           <div ref={messagesPanelRef} data-testid="maia-floating-message-panel" className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center text-center gap-4 pt-6">
                <div className="w-14 h-14 rounded-full bg-[#D1A84B]/10 border border-[#D1A84B]/20 flex items-center justify-center">
                  <Activity className="w-7 h-7 text-[#D1A84B]" />
                </div>
                <div>
                  <p className="text-white font-semibold text-sm">Ask MAIA anything</p>
                  <p className="text-[#8A9BB0] text-xs mt-1">Quick answers without leaving the page.</p>
                </div>
                <div className="w-full space-y-2">
                  {QUICK_STARTERS.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => setInput(q)}
                      className="w-full text-left px-3 py-2 rounded-lg bg-[#070B14] border border-[#1B2331] text-xs text-[#8A9BB0] hover:text-white hover:border-[#D1A84B]/40 transition-colors flex items-center justify-between group"
                    >
                      <span>{q}</span>
                      <Sparkles className="w-3 h-3 opacity-0 group-hover:opacity-100 group-hover:text-[#D1A84B] transition-opacity" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, i) => (
                <div key={i} className={`flex gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  {msg.role === "assistant" && (
                    <div className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center border ${
                      msg.studyMode ? "bg-purple-600 border-purple-400" : "bg-[#D1A84B]/20 border-[#D1A84B]/40"
                    }`}>
                      {msg.studyMode ? <BookOpen className="w-3 h-3 text-white" /> : <Activity className="w-3 h-3 text-[#D1A84B]" />}
                    </div>
                  )}
                  <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                    msg.role === "user"
                      ? "bg-[#1B2331] text-white"
                      : "bg-[#070B14] text-[#8A9BB0] border border-[#1B2331]"
                  }`}>
                    {msg.role === "assistant" && msg.content === "" && !msg.blocks?.length && !msg.citations?.length ? (
                      <div className="flex gap-1 items-center h-4">
                        <div className="w-1.5 h-1.5 bg-[#8A9BB0] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                        <div className="w-1.5 h-1.5 bg-[#8A9BB0] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                        <div className="w-1.5 h-1.5 bg-[#8A9BB0] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                    ) : (
                      <>
                        {msg.role === "assistant" && msg.studyMode && msg.content && (
                          <div className={`text-[10px] mb-2 pb-1.5 border-b border-[#1B2331] ${
                            msg.coach?.sourceMode === "general" ? "text-amber-300"
                              : msg.coach?.sourceMode === "online" ? "text-sky-300" : "text-purple-300"
                          }`}>
                            {msg.coach?.sourceMode === "general"
                              ? "Supplemental nursing knowledge — not in your course library"
                              : msg.coach?.sourceMode === "online"
                                ? "Online research"
                                : "Course-grounded Study Mode response"}
                          </div>
                        )}
                        <MaiaMessageRenderer
                          content={msg.content}
                          blocks={msg.blocks}
                          citations={msg.citations}
                          learningState={learningState}
                          onLearningStateChange={updateLearningState}
                          onFollowUp={send}
                          onIllustrationRetry={retryIllustration}
                          onIllustrationCancel={cancelIllustration}
                          compact
                          messageKey={`message-${i}`}
                        />
                        {msg.isUpgradePrompt && (
                          <Link
                            to="/pricing"
                            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D1A84B]/10 border border-[#D1A84B]/40 text-[#D1A84B] text-xs font-semibold hover:bg-[#D1A84B]/20 transition-colors"
                          >
                            Upgrade your plan
                          </Link>
                        )}
                        {msg.isError && i === messages.length - 1 && (
                          <button
                            onClick={clearError}
                            className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B2331] border border-[#1B2331] text-white text-xs font-semibold hover:bg-[#263041] transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" /> Try again
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {msg.role === "user" && (
                    <div className="w-6 h-6 rounded-full bg-[#1B2331] shrink-0 flex items-center justify-center">
                      <User className="w-3 h-3 text-[#8A9BB0]" />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Stuck-stream recovery banner */}
          {stuckStreaming && (
            <button
              onClick={clearError}
              className="w-full px-4 py-2 bg-amber-500/10 border-t border-amber-500/25 text-amber-300 text-xs font-medium hover:bg-amber-500/20 transition-colors text-left"
            >
              MAIA isn't responding — tap to reset
            </button>
          )}

          {/* Input */}
          <div className="p-3 border-t border-[#1B2331] bg-[#070B14]/40">
            {pageContext && (
              <button
                onClick={useThisPage}
                className="mb-2 w-full flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/10 border border-purple-500/25 text-purple-300 hover:bg-purple-600/20 text-xs font-medium transition-colors"
              >
                <Eye className="w-3.5 h-3.5" /> Use what I'm looking at
              </button>
            )}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInput(prev => prev.trim()
                  ? `${prev.trim()}\nPlease include a source-grounded structured diagram.`
                  : "Create a source-grounded flowchart explaining this concept.")}
                disabled={isStreaming || isIllustrationPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/10 disabled:opacity-50"
              >
                <Activity className="h-3 w-3" /> Request diagram
              </button>
              <button
                type="button"
                onClick={() => {
                  requestIllustration(input.trim() || pageContext || "Create an educational illustration for my last question.");
                  setInput("");
                }}
                disabled={isStreaming || isIllustrationPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-purple-200 hover:bg-purple-500/10 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" /> Create illustration
              </button>
              {isIllustrationPending && (
                <button type="button" onClick={cancelIllustration} className="ml-auto text-[11px] font-semibold text-amber-200 hover:text-white">Cancel generation</button>
              )}
            </div>
            <div className="relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={studyMode ? "Ask about your materials..." : "Ask MAIA a question..."}
                rows={1}
                className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl py-2.5 pl-3 pr-11 text-sm text-white placeholder:text-[#8A9BB0]/60 focus:outline-none focus:border-[#D1A84B] resize-none min-h-[44px] max-h-[120px]"
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || isStreaming}
                aria-label="Send message"
                className="absolute right-1.5 bottom-1.5 w-8 h-8 rounded-lg flex items-center justify-center text-white bg-[#D1A84B] hover:bg-[#b8923d] transition-colors disabled:opacity-50 disabled:bg-[#1B2331]"
              >
                {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Crawlable anchor for search engines — visually hidden, always in DOM */}
      <Link to="/maia" className="sr-only" tabIndex={-1} aria-hidden="true">MAIA AI Tutor</Link>

      {/* Bubble — id kept so existing "Explain with MAIA" triggers still work.
          NOTE: this onClick must always fire regardless of streaming state so
          students can toggle the window even when MAIA is stuck. LoginGate's
          document-level capture listener only runs when !isAuthenticated, so
          it never blocks this click for signed-in users — keep it that way. */}
      <button
        id="maia-bubble-btn"
        onClick={() => (onMaiaPage ? navigate("/maia") : toggle())}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-3.5 rounded-full shadow-[0_8px_30px_rgba(209,168,75,0.3)] transition-transform hover:scale-105 active:scale-95 font-medium"
        aria-label="Open MAIA AI tutor"
      >
        {open && !onMaiaPage ? <X className="w-5 h-5" /> : <Activity className="w-5 h-5" />}
        <span>{open && !onMaiaPage ? "Close" : "Ask MAIA"}</span>
      </button>
    </>
  );
}
