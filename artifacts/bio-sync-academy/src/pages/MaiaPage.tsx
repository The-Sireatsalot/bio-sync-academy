import PageMeta from "../components/PageMeta";
import { useState, useRef, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Activity, Send, Sparkles, User, Loader2, BookOpen, Brain, RotateCcw, Plus, Pencil, Trash2, MessageSquare } from "lucide-react";
import { useMaia } from "../contexts/MaiaContext";
import { useStuckStreaming } from "../components/maia/MaiaFloatingWindow";
import MaiaMessageRenderer from "../components/maia/MaiaMessageRenderer";
import StudyCoachPanel from "../components/maia/StudyCoachPanel";

const STARTERS = [
  "Quiz me on beta-blockers",
  "Explain the pathophysiology of heart failure",
  "What are the signs of digoxin toxicity?",
  "Walk me through a peripheral IV insertion",
  "Teach me NCLEX priority delegation rules",
  "What is the SBAR communication technique?",
];

const STUDY_STARTERS = [
  "Summarize my uploaded pharmacology notes",
  "Quiz me from my lecture slides",
  "What are the main drug interactions in my notes?",
  "What did my professor emphasize about cardiac meds?",
];

export default function MaiaPage() {
  const [searchParams] = useSearchParams();
  const contextParam = searchParams.get("context") ?? "";
  const {
    messages, isStreaming, studyMode, setStudyMode, send, clearError,
    learningState, updateLearningState,
    isIllustrationPending, requestIllustration, cancelIllustration, retryIllustration,
    conversations, selectedConversationId, conversationsLoading, conversationsError, conversationLoading,
    newConversation, selectConversation, renameConversation, deleteConversation,
  } = useMaia();
  const stuckStreaming = useStuckStreaming(isStreaming);

  const [input, setInput] = useState(contextParam);
  const messagesPanelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  useEffect(() => {
    const panel = messagesPanelRef.current;
    if (panel) {
      if (typeof panel.scrollTo === "function") panel.scrollTo({ top: panel.scrollHeight, behavior: "smooth" });
      else panel.scrollTop = panel.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (contextParam) {
      setInput(contextParam);
      inputRef.current?.focus();
    }
  }, [contextParam]);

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

  const starters = studyMode ? STUDY_STARTERS : STARTERS;

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-64px)] bg-[#070B14]">
      <PageMeta
        title="MAIA AI Tutor — Bio-Sync Academy"
        description="Chat with MAIA, your 24/7 AI nursing tutor. Get instant explanations, test prep coaching, and clinical guidance in General Mode or Study Mode."
        path="/maia"
      />
      {/* Topbar with mode toggle */}
      <div className="bg-[#070B14]/90 border-b border-[#1B2331] px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-purple-600 flex items-center justify-center">
            <Activity className="w-3.5 h-3.5 text-white" />
          </div>
          <div>
            <h1 className="text-white font-semibold text-sm leading-none inline">
              MAIA AI Nursing Tutor
            </h1>
            <span className="ml-2 text-[10px] text-purple-300 bg-purple-500/15 border border-purple-500/25 px-2 py-0.5 rounded-full uppercase tracking-wider font-medium">
              AI Tutor
            </span>
          </div>
        </div>

        {/* Study Mode toggle */}
        <div className="flex items-center bg-[#0D1422] border border-[#1B2331] rounded-xl p-1">
          <button
            type="button"
            onClick={() => setStudyMode(false)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              !studyMode
                ? "bg-[#D1A84B] text-white shadow-sm"
                : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">General</span>
          </button>
          <button
            type="button"
            onClick={() => setStudyMode(true)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              studyMode
                ? "bg-purple-600 text-white shadow-sm"
                : "text-[#8A9BB0] hover:text-white"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Study Mode</span>
          </button>
        </div>
      </div>
      <div className="flex flex-1 min-h-0">
      <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-[#1B2331] bg-[#0A101C]">
        <div className="p-4 border-b border-[#1B2331]">
          <button
            type="button"
            onClick={() => void newConversation()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-purple-500"
          >
            <Plus className="h-4 w-4" /> New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {conversationsLoading ? (
            <div className="px-3 py-4 text-sm text-[#8A9BB0]" role="status">Loading chat history…</div>
          ) : conversationsError ? (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-200" role="alert">
              {conversationsError}
            </div>
          ) : conversations.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[#8A9BB0]">
              <MessageSquare className="mx-auto mb-2 h-5 w-5 opacity-60" />
              Your saved chats will appear here.
            </div>
          ) : (
            <div className="space-y-1">
              {conversations.map((conversation) => (
                <div
                  key={conversation.id}
                  data-testid="maia-conversation-item"
                  data-conversation-id={conversation.id}
                  className={`group rounded-xl ${conversation.id === selectedConversationId ? "bg-purple-600/15 border border-purple-500/25" : "border border-transparent hover:bg-[#111B2A]"}`}
                >
                  {editingId === conversation.id ? (
                    <form className="p-2" onSubmit={(event) => {
                      event.preventDefault();
                      if (editingTitle.trim()) void renameConversation(conversation.id, editingTitle).finally(() => setEditingId(null));
                    }}>
                      <input
                        autoFocus
                        value={editingTitle}
                        onChange={(event) => setEditingTitle(event.target.value)}
                        onKeyDown={(event) => { if (event.key === "Escape") setEditingId(null); }}
                        className="w-full rounded-lg border border-purple-500/40 bg-[#070B14] px-2 py-1.5 text-xs text-white outline-none"
                        aria-label="Conversation title"
                      />
                    </form>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => void selectConversation(conversation.id)} className="min-w-0 flex-1 px-3 py-2.5 text-left">
                        <p className="truncate text-sm font-medium text-white">{conversation.title}</p>
                        <p className="mt-0.5 text-[10px] text-[#8A9BB0]">{new Date(conversation.updatedAt).toLocaleDateString()}</p>
                      </button>
                      <button type="button" title="Rename conversation" aria-label={`Rename ${conversation.title}`} onClick={() => { setEditingId(conversation.id); setEditingTitle(conversation.title); }} className="p-1.5 text-[#8A9BB0] opacity-0 group-hover:opacity-100 hover:text-white">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" title="Delete conversation" aria-label={`Delete ${conversation.title}`} onClick={() => {
                        if (window.confirm("Delete this MAIA conversation? This cannot be undone.")) void deleteConversation(conversation.id);
                      }} className="mr-1.5 p-1.5 text-[#8A9BB0] opacity-0 group-hover:opacity-100 hover:text-red-300">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">

      {/* Study Mode banner */}
      {studyMode && (
        <div className="bg-purple-600/10 border-b border-purple-500/20 px-4 sm:px-6 lg:px-8 py-2.5 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-purple-400 shrink-0" />
          <p className="text-purple-300 text-xs">
            <span className="font-semibold">Study Mode</span> — MAIA answers using your uploaded documents. Upload materials in{" "}
            <a href="/files" className="underline hover:text-purple-200">Document Library</a> to ground responses in your notes.
          </p>
        </div>
      )}
      {studyMode && (
        <div className="px-4 sm:px-6 lg:px-8 pt-3">
          <div className="max-w-3xl mx-auto">
            <StudyCoachPanel />
          </div>
        </div>
      )}

      {/* Messages Area */}
      <div ref={messagesPanelRef} data-testid="maia-message-panel" className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className="max-w-3xl mx-auto space-y-6 pb-20">

          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[40vh] text-center space-y-8 animate-in fade-in">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center border ${
                studyMode
                  ? "bg-purple-500/10 border-purple-500/20"
                  : "bg-[#D1A84B]/10 border-[#D1A84B]/20"
              }`}>
                {studyMode
                  ? <BookOpen className="w-10 h-10 text-purple-400" />
                  : <Activity className="w-10 h-10 text-[#D1A84B]" />
                }
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-white">
                  {studyMode ? "Study your materials with MAIA" : "How can I help you study today?"}
                </h2>
                <p className="text-[#8A9BB0]">
                  {studyMode
                    ? "Ask questions about your uploaded notes, slides, or syllabi."
                    : "Ask any nursing, pharmacology, or clinical question."}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
                {starters.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => setInput(q)}
                    className="p-4 rounded-xl bg-[#0D1422] border border-[#1B2331] text-left text-sm text-[#8A9BB0] hover:text-white hover:border-[#D1A84B]/50 transition-all hover:-translate-y-0.5 flex items-center justify-between group"
                  >
                    <span>{q}</span>
                    <Sparkles className="w-4 h-4 opacity-0 group-hover:opacity-100 group-hover:text-[#D1A84B] transition-opacity" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, i) => (
              <div
                key={i}
                data-testid={`maia-message-${msg.role}`}
                className={`flex gap-4 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center border ${
                    msg.studyMode
                      ? "bg-purple-600 border-purple-400"
                      : "bg-[#D1A84B]/20 border-[#D1A84B]/40"
                  }`}>
                    {msg.studyMode
                      ? <BookOpen className="w-4 h-4 text-white" />
                      : <Activity className="w-4 h-4 text-[#D1A84B]" />
                    }
                  </div>
                )}

                <div className={`max-w-[85%] rounded-2xl p-4 ${
                  msg.role === "user"
                    ? "bg-[#1B2331] text-white border border-[#1B2331]"
                    : "bg-[#0D1422] text-[#8A9BB0] border border-[#1B2331]"
                }`}>
                  {msg.role === "assistant" && msg.studyMode && msg.content && (
                    <div className={`flex items-center gap-1.5 text-xs mb-2 pb-2 border-b border-[#1B2331] ${
                      msg.coach?.sourceMode === "general" ? "text-amber-300"
                        : msg.coach?.sourceMode === "online" ? "text-sky-300" : "text-purple-400"
                    }`}>
                      <BookOpen className="w-3 h-3" />
                      {msg.coach?.sourceMode === "general"
                        ? "Supplemental nursing knowledge — not in your course library"
                        : msg.coach?.sourceMode === "online"
                          ? "Online research"
                          : "Course-grounded Study Mode response"}
                    </div>
                  )}
                  {msg.role === "assistant" && msg.content === "" && !msg.blocks?.length && !msg.citations?.length ? (
                    <div className="flex gap-1 items-center h-5">
                      <div className="w-1.5 h-1.5 bg-[#8A9BB0] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <div className="w-1.5 h-1.5 bg-[#8A9BB0] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <div className="w-1.5 h-1.5 bg-[#8A9BB0] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                  ) : (
                    <div className="max-w-none">
                      <MaiaMessageRenderer
                        content={msg.content}
                        blocks={msg.blocks}
                        citations={msg.citations}
                        learningState={learningState}
                        onLearningStateChange={updateLearningState}
                        onFollowUp={send}
                        onIllustrationRetry={retryIllustration}
                        onIllustrationCancel={cancelIllustration}
                        messageKey={`message-${i}`}
                      />
                      {msg.isUpgradePrompt && (
                        <Link
                          to="/pricing"
                          className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D1A84B]/10 border border-[#D1A84B]/40 text-[#D1A84B] text-sm font-semibold hover:bg-[#D1A84B]/20 transition-colors no-underline"
                        >
                          Upgrade your plan
                        </Link>
                      )}
                      {msg.isError && i === messages.length - 1 && (
                        <button
                          onClick={clearError}
                          className="mt-3 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1B2331] border border-[#1B2331] text-white text-sm font-semibold hover:bg-[#263041] transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" /> Try again
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-full bg-[#1B2331] flex-shrink-0 flex items-center justify-center border border-[#1B2331]">
                    <User className="w-4 h-4 text-[#8A9BB0]" />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Stuck-stream recovery banner */}
      {stuckStreaming && (
        <button
          onClick={clearError}
          className="w-full px-4 py-2.5 bg-amber-500/10 border-t border-amber-500/25 text-amber-300 text-sm font-medium hover:bg-amber-500/20 transition-colors"
        >
          MAIA isn't responding — tap to reset
        </button>
      )}

      {/* Input Area */}
      <div className="p-4 bg-[#070B14] border-t border-[#1B2331]">
        <div className="max-w-3xl mx-auto">
          {/* Mode indicator above input */}
          <div className="flex items-center gap-2 mb-2">
            <span className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
              studyMode
                ? "bg-purple-500/10 text-purple-400 border-purple-500/25"
                : "bg-[#D1A84B]/10 text-[#D1A84B] border-[#D1A84B]/25"
            }`}>
              {studyMode ? <><BookOpen className="w-3 h-3" /> Study Mode</> : <><Brain className="w-3 h-3" /> General Mode</>}
            </span>
          </div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInput(prev => prev.trim()
                  ? `${prev.trim()}\nPlease include a source-grounded structured diagram.`
                  : "Create a source-grounded flowchart explaining this concept.")}
                disabled={isStreaming || isIllustrationPending}
                data-testid="button-request-diagram"
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/10 disabled:opacity-50"
              >
                Diagram request
              </button>
              <button
                type="button"
                onClick={() => {
                  requestIllustration(input.trim() || contextParam || "Create an educational illustration for my last question.");
                  setInput("");
                }}
                disabled={isStreaming || isIllustrationPending}
                data-testid="button-request-illustration"
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/25 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/10 disabled:opacity-50"
              >
                Illustration request
              </button>
              {isIllustrationPending && (
                <button type="button" onClick={cancelIllustration} data-testid="button-cancel-illustration" className="ml-auto text-xs font-semibold text-amber-200 hover:text-white">Cancel generation</button>
              )}
            </div>

          <div className="relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={studyMode ? "Ask about your uploaded materials..." : "Ask MAIA a nursing question..."}
              className={`w-full bg-[#0D1422] border rounded-2xl py-4 pl-4 pr-14 text-white placeholder:text-[#8A9BB0]/60 focus:outline-none focus:ring-1 resize-none min-h-[60px] max-h-[200px] transition-colors ${
                studyMode
                  ? "border-purple-500/30 focus:border-purple-500 focus:ring-purple-500/30"
                  : "border-[#1B2331] focus:border-[#D1A84B] focus:ring-[#D1A84B]/30"
              }`}
              rows={1}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isStreaming}
              className={`absolute right-2 bottom-2 w-10 h-10 rounded-xl flex items-center justify-center text-white transition-colors disabled:opacity-50 disabled:bg-[#1B2331] ${
                studyMode
                  ? "bg-purple-600 hover:bg-purple-700"
                  : "bg-[#D1A84B] hover:bg-[#b8923d]"
              }`}
            >
              {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div className="text-center mt-2">
          <span className="text-xs text-[#8A9BB0]/50">MAIA can make mistakes. Verify important clinical information.</span>
        </div>
      </div>
      </div>
    </div>
    </div>
  );
}
