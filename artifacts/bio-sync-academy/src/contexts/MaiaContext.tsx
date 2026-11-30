import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from "react";
import {
  maiaBlockSchema,
  maiaStreamEventSchema,
  maiaSourceRefSchema,
  type MaiaBlock,
  type MaiaCoach,
  type MaiaCoachAction,
  type MaiaSourceMode,
  type MaiaSourceRef,
  type MaiaStreamEvent,
} from "@workspace/api-zod/maia";
import { api } from "../lib/api";
import { useOptionalAuth } from "./AuthContext";

function stripIllustrationImage(block: MaiaBlock): MaiaBlock {
  if (block.kind !== "illustration" || !block.imageDataUrl) return block;
  return {
    ...block,
    status: "error",
    imageDataUrl: undefined,
    errorMessage: "This AI-generated illustration is available only in the current chat session.",
    retryable: true,
  };
}

function stripIllustrationImages(message: MaiaMessage): MaiaMessage {
  return message.blocks?.some(block => block.kind === "illustration" && block.imageDataUrl)
    ? { ...message, blocks: message.blocks.map(stripIllustrationImage) }
    : message;
}

export type MaiaMessage = {
  role: "user" | "assistant";
  content: string;
  studyMode?: boolean;
  isUpgradePrompt?: boolean;
  isError?: boolean;
  blocks?: MaiaBlock[];
  citations?: MaiaSourceRef[];
  coach?: MaiaCoach;
  streamErrors?: Array<{
    code: string;
    message: string;
    retryable: boolean;
  }>;
};

export type MaiaLearningState = {
  revealed?: boolean;
  selectedOptionId?: string;
  submitted?: boolean;
  completed?: boolean;
  completedStepIds?: string[];
};

export type MaiaSourceFile = {
  id: string;
  name: string;
  ingestionStatus?: "processing" | "ready" | "partially_readable" | "failed";
  charCount?: number;
};

export type MaiaSendOptions = {
  sourceMode?: MaiaSourceMode;
};

export type MaiaConversationSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  settings: {
    studyMode: boolean;
    sourceMode: MaiaSourceMode;
    excludedFileIds: string[];
    coach: MaiaCoach | null;
    learningState: Record<string, MaiaLearningState>;
  };
};

/** Abort a stream if it hasn't finished within this window. */
const STREAM_TIMEOUT_MS = 45_000;

const EXCLUDED_SOURCES_KEY = "bsa_maia_excluded_sources";
const REMEMBER_EXCLUSIONS_KEY = "bsa_maia_remember_exclusions";

function loadMessages(): MaiaMessage[] {
  try {
    const raw = localStorage.getItem("bsa_maia_messages");
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((message): message is MaiaMessage => {
      if (!message || typeof message !== "object") return false;
      const candidate = message as Partial<MaiaMessage>;
      return (candidate.role === "user" || candidate.role === "assistant")
        && typeof candidate.content === "string"
        && (!candidate.blocks || (Array.isArray(candidate.blocks)
          && candidate.blocks.every((block) => maiaBlockSchema.safeParse(block).success)))
        && (!candidate.citations || (Array.isArray(candidate.citations)
          && candidate.citations.every((citation) => maiaSourceRefSchema.safeParse(citation).success)));
    });
  } catch {
    return [];
  }
}

function loadExcludedFileIds(): string[] {
  try {
    const raw = localStorage.getItem(EXCLUDED_SOURCES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string").slice(0, 100)
      : [];
  } catch {
    return [];
  }
}

function saveExcludedFileIds(ids: string[]) {
  try {
    localStorage.setItem(EXCLUDED_SOURCES_KEY, JSON.stringify(ids.slice(0, 100)));
  } catch {
    // storage may be full or disabled
  }
}

function loadRememberExclusions(): boolean {
  try {
    return localStorage.getItem(REMEMBER_EXCLUSIONS_KEY) !== "false";
  } catch {
    return true;
  }
}

type MaiaContextType = {
  messages: MaiaMessage[];
  isStreaming: boolean;
  studyMode: boolean;
  setStudyMode: (v: boolean) => void;
  send: (text: string, options?: MaiaSendOptions) => void;
  resetConversation: () => void;
  /** True when the last assistant message is an error / upgrade prompt. */
  hasError: boolean;
  /** Removes the last error bubble (and its user message) and resets streaming state. */
  clearError: () => void;
  // Floating window visibility
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
  // Page context — a short description of what the user is currently viewing
  pageContext: string | null;
  setPageContext: (ctx: string | null) => void;
  learningState: Record<string, MaiaLearningState>;
  updateLearningState: (blockId: string, update: Partial<MaiaLearningState>) => void;
  studySources: MaiaSourceFile[];
  excludedFileIds: string[];
  toggleExcludedFile: (fileId: string) => void;
  rememberExclusions: boolean;
  setRememberExclusions: (value: boolean) => void;
  coach: MaiaCoach | null;
  runCoachAction: (action: MaiaCoachAction) => void;
  isIllustrationPending: boolean;
  requestIllustration: (prompt: string) => void;
  cancelIllustration: () => void;
  retryIllustration: () => void;
  conversations: MaiaConversationSummary[];
  selectedConversationId: string | null;
  conversationsLoading: boolean;
  conversationsError: string | null;
  conversationLoading: boolean;
  refreshConversations: () => Promise<void>;
  selectConversation: (id: string) => Promise<void>;
  newConversation: () => Promise<void>;
  renameConversation: (id: string, title: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  closeFloatingSession: () => void;
};

const MaiaContext = createContext<MaiaContextType | undefined>(undefined);

export function MaiaProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, loading: authLoading, providerPresent } = useOptionalAuth();
  const previousAuthUserIdRef = useRef<string | null | undefined>(undefined);
  const [messages, setMessages] = useState<MaiaMessage[]>(() => providerPresent ? [] : loadMessages());
  const [isStreaming, setIsStreaming] = useState(false);
  const [studyMode, setStudyModeState] = useState(false);
  const [studySources, setStudySources] = useState<MaiaSourceFile[]>([]);
  const [excludedFileIds, setExcludedFileIds] = useState<string[]>(loadExcludedFileIds);
  const [rememberExclusions, setRememberExclusionsState] = useState(loadRememberExclusions);
  const [coach, setCoach] = useState<MaiaCoach | null>(null);
  const [sourceMode, setSourceMode] = useState<MaiaSourceMode>("course");
  const [open, setOpen] = useState(false);
  const [pageContext, setPageContext] = useState<string | null>(null);
  const [learningState, setLearningState] = useState<Record<string, MaiaLearningState>>({});
  const [isIllustrationPending, setIsIllustrationPending] = useState(false);
  const [conversations, setConversations] = useState<MaiaConversationSummary[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [conversationLoading, setConversationLoading] = useState(false);

  const pendingRef = useRef("");
  const streamDoneRef = useRef(false);
  const animTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const illustrationAbortRef = useRef<AbortController | null>(null);
  const illustrationPromptRef = useRef("");
  const messagesRef = useRef<MaiaMessage[]>([]);
  const conversationIdRef = useRef<string | null>(null);
  const conversationRefreshRequestRef = useRef(0);
  const conversationLoadRequestRef = useRef(0);
  const visibleSessionRevisionRef = useRef(0);
  messagesRef.current = messages;
  conversationIdRef.current = selectedConversationId;

  // Isolated consumers such as SSR/unit harnesses may intentionally render
  // without AuthProvider. Keep their legacy in-memory fixture compatibility;
  // the real app always has AuthProvider and never persists guest history.
  useEffect(() => {
    if (providerPresent || messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role === "assistant" && lastMsg.content === "") return;
    try { localStorage.setItem("bsa_maia_messages", JSON.stringify(messages.slice(-100).map((message) => stripIllustrationImages(message)))); } catch { /* disabled storage */ }
  }, [messages, providerPresent]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) clearTimeout(animTimerRef.current);
    };
  }, []);

  // Typewriter tick — drains pendingRef into the last assistant message so the
  // reveal animation stays smooth even when the proxy delivers data in bursts.
  const startTypewriter = useCallback(() => {
    const tick = () => {
      const pending = pendingRef.current;
      const done = streamDoneRef.current;

      if (pending.length === 0) {
        if (done) {
          animTimerRef.current = null;
          setIsStreaming(false);
          return;
        }
        animTimerRef.current = setTimeout(tick, 16);
        return;
      }

      const charsPerTick = done ? Math.min(pending.length, 24) : 1;
      const chars = pending.slice(0, charsPerTick);
      pendingRef.current = pending.slice(charsPerTick);

      setMessages(prev => {
        const msgs = [...prev];
        for (let i = msgs.length - 1; i >= 0; i--) {
          if (msgs[i].role === "assistant") {
            msgs[i] = { ...msgs[i], content: msgs[i].content + chars };
            break;
          }
        }
        return msgs;
      });

      animTimerRef.current = setTimeout(tick, done ? 8 : 80);
    };

    animTimerRef.current = setTimeout(tick, 16);
  }, []);

  const updateAssistant = useCallback((update: (message: MaiaMessage) => MaiaMessage) => {
    setMessages(prev => {
      const msgs = [...prev];
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === "assistant") {
          msgs[i] = update(msgs[i]);
          break;
        }
      }
      return msgs;
    });
  }, []);

  const clearVisibleSession = useCallback(() => {
    visibleSessionRevisionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    illustrationAbortRef.current?.abort();
    illustrationAbortRef.current = null;
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    pendingRef.current = "";
    streamDoneRef.current = false;
    setLearningState({});
    setCoach(null);
    setSourceMode("course");
    setMessages([]);
    conversationIdRef.current = null;
    setSelectedConversationId(null);
    setIsStreaming(false);
    setIsIllustrationPending(false);
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    const requestId = ++conversationLoadRequestRef.current;
    const sessionRevision = visibleSessionRevisionRef.current;
    setConversationLoading(true);
    setConversationsError(null);
    try {
      const data = await api.maia.conversation(id);
      if (
        requestId !== conversationLoadRequestRef.current
        || sessionRevision !== visibleSessionRevisionRef.current
      ) {
        return;
      }
      const settings = data.conversation.settings;
      conversationIdRef.current = id;
      setSelectedConversationId(id);
      setMessages(data.messages.map((message) => ({
        role: message.role,
        content: message.content,
        studyMode: message.studyMode,
        blocks: message.blocks?.map((block) => stripIllustrationImage(block as MaiaBlock)),
        citations: message.citations,
        coach: message.coach,
      })));
      setStudyModeState(settings.studyMode);
      setSourceMode(settings.sourceMode);
      setExcludedFileIds(settings.excludedFileIds ?? []);
      setCoach(settings.coach ?? null);
      setLearningState(settings.learningState ?? {});
    } catch (error) {
      if (requestId === conversationLoadRequestRef.current && sessionRevision === visibleSessionRevisionRef.current) {
        setConversationsError(error instanceof Error ? error.message : "Could not load this conversation.");
      }
    } finally {
      if (requestId === conversationLoadRequestRef.current) {
        setConversationLoading(false);
      }
    }
  }, []);

  const refreshConversations = useCallback(async (options: { loadSelected?: boolean } = {}) => {
    const requestId = ++conversationRefreshRequestRef.current;
    const sessionRevision = visibleSessionRevisionRef.current;
    const loadSelected = options.loadSelected ?? true;
    if (!isAuthenticated) {
      if (requestId !== conversationRefreshRequestRef.current) return;
      setConversations([]);
      setSelectedConversationId(null);
      conversationIdRef.current = null;
      return;
    }
    setConversationsLoading(true);
    setConversationsError(null);
    try {
      const data = await api.maia.conversations();
      // A send, conversation switch, new chat, or explicit close may have
      // changed the visible session while this request was in flight. Its
      // response may still be useful to the server cache, but it must not
      // clear or replace the newer client session.
      if (
        requestId !== conversationRefreshRequestRef.current
        || sessionRevision !== visibleSessionRevisionRef.current
      ) {
        return;
      }
      setConversations(data.conversations);
      const selected = conversationIdRef.current;
      const next = selected && data.conversations.some((item) => item.id === selected)
        ? selected
        : data.conversations[0]?.id ?? null;
      if (next && loadSelected) await loadConversation(next);
      else {
        if (next) return;
        conversationIdRef.current = null;
        setSelectedConversationId(null);
        clearVisibleSession();
      }
    } catch (error) {
      if (requestId === conversationRefreshRequestRef.current && sessionRevision === visibleSessionRevisionRef.current) {
        setConversationsError(error instanceof Error ? error.message : "Could not load MAIA history.");
      }
    } finally {
      if (requestId === conversationRefreshRequestRef.current) {
        setConversationsLoading(false);
      }
    }
  }, [clearVisibleSession, isAuthenticated, loadConversation]);

  useEffect(() => {
    if (!providerPresent) return;
    const userId = user?.id ?? null;
    if (
      previousAuthUserIdRef.current !== undefined &&
      previousAuthUserIdRef.current !== userId
    ) {
      setConversations([]);
      setSelectedConversationId(null);
      clearVisibleSession();
    }
    previousAuthUserIdRef.current = userId;
  }, [clearVisibleSession, providerPresent, user?.id]);

  useEffect(() => {
    if (!providerPresent) return;
    if (authLoading) return;
    if (!isAuthenticated) {
      setConversations([]);
      setSelectedConversationId(null);
      clearVisibleSession();
      return;
    }
    void refreshConversations();
  }, [authLoading, clearVisibleSession, isAuthenticated, providerPresent, refreshConversations]);

  const selectConversation = useCallback(async (id: string) => {
    if (id === selectedConversationId && !conversationLoading) return;
    clearVisibleSession();
    await loadConversation(id);
  }, [clearVisibleSession, conversationLoading, loadConversation, selectedConversationId]);

  const newConversation = useCallback(async () => {
    if (!isAuthenticated) {
      clearVisibleSession();
      setSelectedConversationId(null);
      return;
    }
    clearVisibleSession();
    const data = await api.maia.createConversation({
      studyMode: false,
      sourceMode: "course",
      excludedFileIds,
      coach: null,
      learningState: {},
    });
    const summary = data.conversation as MaiaConversationSummary;
    setConversations((previous) => [summary, ...previous]);
    setSelectedConversationId(summary.id);
  }, [clearVisibleSession, excludedFileIds, isAuthenticated]);

  const renameConversation = useCallback(async (id: string, title: string) => {
    const data = await api.maia.renameConversation(id, title.trim());
    setConversations((previous) => previous.map((item) =>
      item.id === id ? { ...item, ...data.conversation } : item,
    ));
  }, []);

  const deleteConversation = useCallback(async (id: string) => {
    await api.maia.deleteConversation(id);
    const remaining = conversations.filter((item) => item.id !== id);
    setConversations(remaining);
    if (selectedConversationId === id) {
      if (remaining[0]) await loadConversation(remaining[0].id);
      else {
        setSelectedConversationId(null);
        clearVisibleSession();
      }
    }
  }, [clearVisibleSession, conversations, loadConversation, selectedConversationId]);

  const setStudyMode = useCallback((value: boolean) => {
    setStudyModeState(value);
    if (value) setSourceMode("course");
    const id = conversationIdRef.current;
    if (isAuthenticated && id) {
      void api.maia.updateConversationSettings(id, {
        studyMode: value,
        sourceMode: value ? "course" : "general",
        excludedFileIds,
        coach,
        learningState,
      }).catch(() => {});
    }
  }, [coach, excludedFileIds, isAuthenticated, learningState]);

  const refreshStudySources = useCallback(() => {
    const listFiles = api.files?.list;
    if (!listFiles) return;
    let active = true;
    listFiles()
      .then((data) => {
        if (!active) return;
        const files = (data?.files ?? []) as MaiaSourceFile[];
        setStudySources(files.filter((file) =>
          file.ingestionStatus === "ready" || file.ingestionStatus === "partially_readable",
        ));
      })
      .catch(() => {
        if (active) setStudySources([]);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!studyMode) return;
    const cleanup = refreshStudySources();
    const onLibraryChange = () => { void refreshStudySources(); };
    window.addEventListener("biosync-files-changed", onLibraryChange);
    return () => {
      cleanup?.();
      window.removeEventListener("biosync-files-changed", onLibraryChange);
    };
  }, [studyMode, refreshStudySources]);

  const toggleExcludedFile = useCallback((fileId: string) => {
    setExcludedFileIds((previous) => {
      const next = previous.includes(fileId)
        ? previous.filter((id) => id !== fileId)
        : [...previous, fileId];
      if (rememberExclusions) saveExcludedFileIds(next);
      const id = conversationIdRef.current;
      if (isAuthenticated && id) {
        void api.maia.updateConversationSettings(id, {
          studyMode,
          sourceMode,
          excludedFileIds: next,
          coach,
          learningState,
        }).catch(() => {});
      }
      return next;
    });
  }, [coach, isAuthenticated, learningState, rememberExclusions, sourceMode, studyMode]);

  const setRememberExclusions = useCallback((value: boolean) => {
    setRememberExclusionsState(value);
    try {
      localStorage.setItem(REMEMBER_EXCLUSIONS_KEY, String(value));
      if (value) saveExcludedFileIds(excludedFileIds);
      else localStorage.removeItem(EXCLUDED_SOURCES_KEY);
    } catch {
      // storage may be full or disabled
    }
  }, [excludedFileIds]);

  const ensureSelectedConversation = useCallback(async () => {
    if (!isAuthenticated) return null;
    if (conversationIdRef.current) return conversationIdRef.current;
    const data = await api.maia.createConversation({
      studyMode,
      sourceMode: studyMode ? sourceMode : "general",
      excludedFileIds,
      coach,
      learningState,
    });
    const summary = data.conversation as MaiaConversationSummary;
    conversationIdRef.current = summary.id;
    setSelectedConversationId(summary.id);
    setConversations((previous) => [summary, ...previous]);
    return summary.id;
  }, [coach, excludedFileIds, isAuthenticated, learningState, sourceMode, studyMode]);

  const send = useCallback((text: string, options?: MaiaSendOptions) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;

    // Invalidate any bootstrap/history request that started before this
    // message. The new message is now the source of truth for the visible
    // session, even while its account conversation is being created.
    visibleSessionRevisionRef.current += 1;
    const history = messagesRef.current.map(m => ({
      role: m.role,
      content: m.content,
      studyMode: m.studyMode,
      blocks: m.blocks?.map(stripIllustrationImage),
      citations: m.citations,
    }));
    const mode = studyMode;
    const requestSourceMode = options?.sourceMode ?? (studyMode ? sourceMode : "general");

    setMessages(prev => [
      ...prev,
      { role: "user", content: trimmed, studyMode: mode },
      { role: "assistant", content: "", studyMode: mode },
    ]);
    setIsStreaming(true);

    pendingRef.current = "";
    streamDoneRef.current = false;
    if (animTimerRef.current) clearTimeout(animTimerRef.current);
    startTypewriter();

    // Abort any previous in-flight stream (shouldn't happen given the guard,
    // but keeps us safe from double-streams if state gets out of sync).
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    // Hard timeout: if the stream hasn't finished within the window, abort so
    // isStreaming always resets and the student can send again.
    const timeoutId = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);

    (async () => {
      try {
        const conversationId = await ensureSelectedConversation();
        const response = await api.maia.chat(
          {
            message: trimmed,
            history,
            studyMode: mode,
            conversationId: conversationId ?? undefined,
            excludedFileIds: mode ? excludedFileIds : undefined,
            sourceMode: mode ? requestSourceMode : undefined,
            coachState: mode && coach ? {
              objective: coach.objective,
              intent: coach.intent,
              examDate: coach.examDate,
              availableMinutes: coach.availableMinutes,
              completedStepIds: coach.completedStepIds,
            } : undefined,
            learningState,
          },
          { signal: controller.signal }
        );

        // Treat HTTP error statuses as failures so the catch block can show
        // a meaningful message rather than silently displaying nothing.
        if (!response.ok) {
          let errMsg = "I'm having trouble connecting right now. Please try again.";
          try {
            const data = await response.json();
            if (response.status === 402) {
              errMsg = "You've used up your MAIA credits. Upgrade your plan to keep chatting, or wait until tomorrow for your credits to refresh.";
            } else if (response.status === 401) {
              errMsg = "Your session could not be verified. Sign out, then sign in again to continue with MAIA.";
            } else if (response.status === 429) {
              errMsg = data.error ?? "Too many requests. Please wait a moment and try again.";
            } else if (data?.error) {
              errMsg = data.error;
            }
          } catch { /* ignore parse errors */ }
          throw new Error(errMsg);
        }

        if (!response.body) throw new Error("No response body");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let lineBuffer = "";
        let typedProtocol = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split("\n");
          lineBuffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === "[DONE]") continue;
            let parsed: unknown;
            try {
              parsed = JSON.parse(raw);
            } catch {
              continue;
            }

            const eventResult = maiaStreamEventSchema.safeParse(parsed);
            if (eventResult.success) {
              typedProtocol = true;
              const event = eventResult.data as MaiaStreamEvent;
              if (event.type === "text_delta") {
                pendingRef.current += event.content;
              } else if (event.type === "citation") {
                updateAssistant((assistant) => ({
                  ...assistant,
                  citations: [
                    ...(assistant.citations ?? []).filter((citation) => citation.id !== event.citation.id),
                    event.citation,
                  ],
                }));
              } else if (event.type === "block") {
                updateAssistant((assistant) => ({
                  ...assistant,
                  blocks: [
                    ...(assistant.blocks ?? []).filter((block) => block.id !== event.block.id),
                    event.block,
                  ],
                }));
              } else if (event.type === "complete") {
                // A proxy or retry must not finish the same response twice.
                streamDoneRef.current = true;
              } else if (event.type === "coach") {
                setCoach(event.coach);
                setSourceMode(event.coach.sourceMode);
                updateAssistant((assistant) => ({ ...assistant, coach: event.coach }));
              } else if (event.type === "error") {
                if (event.fatal) throw new Error(event.message);
                updateAssistant((assistant) => ({
                  ...assistant,
                  streamErrors: [
                    ...(assistant.streamErrors ?? []).filter((error) => error.code !== event.code),
                    { code: event.code, message: event.message, retryable: event.retryable },
                  ],
                }));
              }
              continue;
            }

            // Keep accepting the original {content} / {error} SSE shape for
            // older servers and guest responses. The typed server mirrors
            // these events for old clients, so ignore those mirrors here.
            if (typedProtocol) continue;
            if (typeof parsed === "object" && parsed !== null && "content" in parsed
              && typeof parsed.content === "string" && !("type" in parsed)) {
              pendingRef.current += parsed.content;
              continue;
            }
            if (typeof parsed === "object" && parsed !== null && "error" in parsed
              && typeof parsed.error === "string" && !("type" in parsed)) {
              throw new Error(parsed.error);
            }
          }
        }
        if (lineBuffer.startsWith("data: ")) {
          const raw = lineBuffer.slice(6).trim();
          if (raw && raw !== "[DONE]") {
            try {
              const parsed = JSON.parse(raw);
              if (typeof parsed === "object" && parsed !== null && "content" in parsed
                && typeof parsed.content === "string" && !("type" in parsed)) {
                pendingRef.current += parsed.content;
              }
            } catch { /* incomplete trailing SSE line */ }
          }
        }
        // A legacy server has no complete event; EOF remains a successful end.
        streamDoneRef.current = true;
        if (conversationId) void refreshConversations({ loadSelected: false });
      } catch (err) {
        if (animTimerRef.current) {
          clearTimeout(animTimerRef.current);
          animTimerRef.current = null;
        }
        pendingRef.current = "";
        streamDoneRef.current = true;
        const isAbort = err instanceof DOMException && err.name === "AbortError";
        const errMsg = isAbort
          ? "MAIA took too long to respond — please try again."
          : err instanceof Error
            ? err.message
            : "I'm having trouble connecting right now. Please try again later.";
        const isUpgradePrompt = errMsg.includes("You've used up your MAIA credits");
        setMessages(prev => {
          const msgs = [...prev];
          const last = msgs[msgs.length - 1];
          if (last?.role === "assistant" && !last.content) {
            msgs[msgs.length - 1] = { ...last, content: errMsg, isUpgradePrompt, isError: true };
          }
          return msgs;
        });
        setIsStreaming(false);
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === controller) abortRef.current = null;
      }
    })();
  }, [
    isStreaming, studyMode, sourceMode, excludedFileIds, coach, learningState,
    ensureSelectedConversation, refreshConversations, startTypewriter, updateAssistant,
  ]);

  const updateIllustration = useCallback((id: string, update: Partial<MaiaBlock>) => {
    updateAssistant((assistant) => ({
      ...assistant,
      blocks: (assistant.blocks ?? []).map((block) =>
        block.id === id ? { ...block, ...update } as MaiaBlock : block,
      ),
    }));
  }, [updateAssistant]);

  const requestIllustration = useCallback((text: string) => {
    const prompt = text.trim().slice(0, 500);
    if (!prompt || isStreaming || isIllustrationPending) return;
    illustrationPromptRef.current = prompt;
    const illustrationId = `illustration-${Date.now()}`;
    const loadingBlock: MaiaBlock = {
      version: 1,
      id: illustrationId,
      state: "ready",
      kind: "illustration",
      status: "loading",
      prompt,
      altText: `Generating an AI-generated educational illustration for: ${prompt}`,
      attributionLabel: "AI-generated illustration",
      retryable: false,
      sourceRefs: [],
    };
    const sourceRefs = messagesRef.current
      .slice()
      .reverse()
      .find(message => message.role === "assistant" && message.citations?.length)
      ?.citations ?? [];
    const sourceFileIds = sourceRefs
      .flatMap(source => source.fileId ? [source.fileId] : [])
      .filter((id, index, ids) => ids.indexOf(id) === index)
      .slice(0, 20);

    setMessages(prev => [
      ...prev,
      { role: "user", content: `Create an illustration: ${prompt}`, studyMode },
      { role: "assistant", content: "", studyMode, blocks: [loadingBlock] },
    ]);
    setIsIllustrationPending(true);
    const controller = new AbortController();
    illustrationAbortRef.current = controller;

    (async () => {
      try {
        const response = await api.maia.illustration(
          { prompt, studyMode, sourceFileIds },
          { signal: controller.signal },
        );
        if (!response.ok) {
          let message = "The illustration could not be generated right now.";
          try {
            const data = await response.json();
            if (response.status === 402) {
              message = "You've used up your MAIA credits. Upgrade your plan or try again after credits refresh.";
            } else if (typeof data?.error === "string") {
              message = data.error;
            }
          } catch { /* use the safe generic message */ }
          throw new Error(message);
        }
        const data = await response.json() as { block?: unknown };
        const parsed = maiaBlockSchema.safeParse(data.block);
        if (!parsed.success || parsed.data.kind !== "illustration") {
          throw new Error("The illustration response could not be verified safely.");
        }
        updateIllustration(illustrationId, parsed.data);
      } catch (error) {
        const cancelled = error instanceof DOMException && error.name === "AbortError";
        updateIllustration(illustrationId, {
          status: cancelled ? "cancelled" : "error",
          errorMessage: cancelled
            ? "Illustration generation was cancelled."
            : error instanceof Error ? error.message : "The illustration could not be generated right now.",
          retryable: true,
        });
      } finally {
        if (illustrationAbortRef.current === controller) illustrationAbortRef.current = null;
        setIsIllustrationPending(false);
      }
    })();
  }, [isIllustrationPending, isStreaming, studyMode, updateIllustration]);

  const cancelIllustration = useCallback(() => {
    illustrationAbortRef.current?.abort();
  }, []);

  const retryIllustration = useCallback(() => {
    if (illustrationPromptRef.current) requestIllustration(illustrationPromptRef.current);
  }, [requestIllustration]);

  const resetConversation = useCallback(() => {
    clearVisibleSession();
    setSelectedConversationId(null);
    conversationIdRef.current = null;
    if (!providerPresent) {
      try { localStorage.removeItem("bsa_maia_messages"); } catch { /* disabled storage */ }
    }
  }, [clearVisibleSession, providerPresent]);

  // True when the last assistant message is an error (or the upgrade prompt).
  const lastMsg = messages[messages.length - 1];
  const hasError = !!(lastMsg?.role === "assistant" && (lastMsg.isError || lastMsg.isUpgradePrompt));

  // Removes the last error bubble and resets streaming so the student can
  // immediately send a new message without refreshing the page.
  const clearError = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (animTimerRef.current) {
      clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    pendingRef.current = "";
    streamDoneRef.current = false;
    setMessages(prev => {
      const last = prev[prev.length - 1];
      if (last?.role === "assistant" && (last.isError || last.isUpgradePrompt || !last.content)) {
        return prev.slice(0, -1);
      }
      return prev;
    });
    setIsStreaming(false);
  }, []);

  const closeFloatingSession = useCallback(() => {
    clearVisibleSession();
    setSelectedConversationId(null);
    conversationIdRef.current = null;
    setOpen(false);
  }, [clearVisibleSession]);

  const toggle = useCallback(() => {
    if (open) closeFloatingSession();
    else setOpen(true);
  }, [closeFloatingSession, open]);

  const updateLearningState = useCallback((blockId: string, update: Partial<MaiaLearningState>) => {
    setLearningState(prev => ({
      ...prev,
      [blockId]: { ...prev[blockId], ...update },
    }));
    const id = conversationIdRef.current;
    if (isAuthenticated && id) {
      void api.maia.updateConversationSettings(id, {
        studyMode,
        sourceMode,
        excludedFileIds,
        coach,
        learningState: {
          ...learningState,
          [blockId]: { ...learningState[blockId], ...update },
        },
      }).catch(() => {});
    }
    if (update.completed || update.submitted) {
      setCoach((previous) => {
        if (!previous?.currentStepId || previous.completedStepIds.includes(previous.currentStepId)) {
          return previous;
        }
        const completedStepIds = [...previous.completedStepIds, previous.currentStepId];
        const steps = previous.steps.map((step) => ({
          ...step,
          status: completedStepIds.includes(step.id)
            ? "complete" as const
            : step.id === previous.steps.find((candidate) => !completedStepIds.includes(candidate.id))?.id
              ? "current" as const
              : "upcoming" as const,
        }));
        const next = steps.find((step) => step.status === "current");
        return {
          ...previous,
          completedStepIds,
          steps,
          currentStepId: next?.id ?? null,
          nextAction: next ? previous.nextAction : null,
        };
      });
    }
  }, [coach, excludedFileIds, isAuthenticated, learningState, sourceMode, studyMode]);

  const runCoachAction = useCallback((action: MaiaCoachAction) => {
    if (isStreaming) return;
    setSourceMode(action.sourceMode);
    send(action.prompt, { sourceMode: action.sourceMode });
  }, [isStreaming, send]);

  return (
    <MaiaContext.Provider
      value={{
        messages: authLoading && providerPresent ? [] : messages,
        isStreaming,
        studyMode,
        setStudyMode,
        send,
        resetConversation,
        hasError,
        clearError,
        open,
        setOpen,
        toggle,
        pageContext,
        setPageContext,
        learningState,
        updateLearningState,
        studySources,
        excludedFileIds,
        toggleExcludedFile,
        rememberExclusions,
        setRememberExclusions,
        coach,
        runCoachAction,
        isIllustrationPending,
        requestIllustration,
        cancelIllustration,
        retryIllustration,
         conversations: authLoading && providerPresent ? [] : conversations,
         selectedConversationId,
         conversationsLoading,
         conversationsError,
         conversationLoading,
         refreshConversations,
         selectConversation,
         newConversation,
         renameConversation,
         deleteConversation,
         closeFloatingSession,
      }}
    >
      {children}
    </MaiaContext.Provider>
  );
}

export function useMaia() {
  const ctx = useContext(MaiaContext);
  if (ctx === undefined) throw new Error("useMaia must be used within a MaiaProvider");
  return ctx;
}

/**
 * Register a short description of what the current page is showing so the
 * floating MAIA window's "Use what I'm looking at" button can pull it in.
 * Automatically clears the context when the component unmounts.
 */
export function useMaiaPageContext(ctx: string | null) {
  const { setPageContext } = useMaia();
  useEffect(() => {
    setPageContext(ctx);
    return () => setPageContext(null);
  }, [ctx, setPageContext]);
}
