import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

import { MaiaProvider, useMaia, useMaiaPageContext, type MaiaConversationSummary } from "./MaiaContext";
import MaiaFloatingWindow from "../components/maia/MaiaFloatingWindow";
import MaiaMessageRenderer from "../components/maia/MaiaMessageRenderer";
import MaiaPage from "../pages/MaiaPage";

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  loading: false,
  providerPresent: false,
}));
const conversationsMock = vi.hoisted(() => vi.fn());
const conversationMock = vi.hoisted(() => vi.fn());
const createConversationMock = vi.hoisted(() => vi.fn());

vi.mock("./AuthContext", () => ({
  useOptionalAuth: () => authState,
}));

// The context talks to the backend through api.maia.chat. We replace it with a
// deterministic streaming stub so tests never hit the network.
const chatMock = vi.fn();
const illustrationMock = vi.fn();
vi.mock("../lib/api", () => ({
  api: {
    maia: {
      chat: (...args: unknown[]) => chatMock(...args),
      illustration: (...args: unknown[]) => illustrationMock(...args),
      conversations: (...args: unknown[]) => conversationsMock(...args),
      conversation: (...args: unknown[]) => conversationMock(...args),
      createConversation: (...args: unknown[]) => createConversationMock(...args),
    },
  },
}));

// Build a minimal Response-like object exposing an SSE body reader, matching the
// shape MaiaContext.send expects (response.body.getReader()).
function makeStreamResponse(text: string) {
  const encoder = new TextEncoder();
  const payload = encoder.encode(
    `data: ${JSON.stringify({ content: text })}\n\ndata: [DONE]\n\n`,
  );
  let sent = false;
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        return {
          read() {
            if (!sent) {
              sent = true;
              return Promise.resolve({ done: false, value: payload });
            }
            return Promise.resolve({ done: true, value: undefined });
          },
        };
      },
    },
  };
}

function makeTypedStreamResponse(text: string) {
  const encoder = new TextEncoder();
  const payload = encoder.encode([
    `data: ${JSON.stringify({ type: "start", version: 1, messageId: "message-1" })}`,
    `data: ${JSON.stringify({ type: "text_delta", version: 1, content: text })}`,
    `data: ${JSON.stringify({ type: "complete", version: 1, messageId: "message-1", blockIds: [] })}`,
    "data: [DONE]",
    "",
  ].join("\n\n"));
  let sent = false;
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        return {
          read() {
            if (!sent) {
              sent = true;
              return Promise.resolve({ done: false, value: payload });
            }
            return Promise.resolve({ done: true, value: undefined });
          },
        };
      },
    },
  };
}

function makeCoachStreamResponse() {
  const encoder = new TextEncoder();
  const coach = {
    objective: "Prepare for my exam",
    intent: "exam_preparation",
    examDate: "2026-09-09",
    availableMinutes: 60,
    sourceMode: "course",
    readySourceCount: 2,
    excludedFileIds: ["file-excluded"],
    currentStepId: "learn-high-yield",
    completedStepIds: ["map-priorities"],
    steps: [
      { id: "map-priorities", title: "Map priorities", description: "Find the high-yield topics.", minutes: 10, status: "complete" },
      { id: "learn-high-yield", title: "Learn high-yield concepts", description: "Study the most important concepts.", minutes: 30, status: "current" },
    ],
    nextAction: {
      kind: "accept_activity",
      label: "Start the next activity",
      prompt: "Continue with the plan.",
      sourceMode: "course",
    },
    actions: [
      {
        kind: "accept_activity",
        label: "Start the next activity",
        prompt: "Continue with the plan.",
        sourceMode: "course",
      },
      {
        kind: "general_knowledge",
        label: "Use general nursing knowledge",
        prompt: "Give me a supplemental answer.",
        sourceMode: "general",
      },
    ],
  };
  const payload = encoder.encode([
    `data: ${JSON.stringify({ type: "start", version: 1, messageId: "message-1" })}`,
    `data: ${JSON.stringify({ type: "coach", version: 1, coach })}`,
    `data: ${JSON.stringify({ type: "text_delta", version: 1, content: "Course-grounded plan." })}`,
    `data: ${JSON.stringify({ type: "complete", version: 1, messageId: "message-1", blockIds: [] })}`,
    "data: [DONE]",
    "",
  ].join("\n\n"));
  let sent = false;
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        return {
          read() {
            if (!sent) {
              sent = true;
              return Promise.resolve({ done: false, value: payload });
            }
            return Promise.resolve({ done: true, value: undefined });
          },
        };
      },
    },
  };
}

function makeDeferredStreamResponse(text: string) {
  const encoder = new TextEncoder();
  const payload = encoder.encode(
    `data: ${JSON.stringify({ content: text })}\n\ndata: [DONE]\n\n`,
  );
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let readCount = 0;
  return {
    response: {
      ok: true,
      status: 200,
      body: {
        getReader() {
          return {
            async read() {
              if (readCount++ === 0) {
                await gate;
                return { done: false, value: payload };
              }
              return { done: true, value: undefined };
            },
          };
        },
      },
    },
    release,
  };
}

beforeEach(() => {
  chatMock.mockReset();
  illustrationMock.mockReset();
  conversationsMock.mockReset();
  conversationMock.mockReset();
  createConversationMock.mockReset();
  authState.isAuthenticated = false;
  authState.loading = false;
  authState.providerPresent = false;
  chatMock.mockResolvedValue(makeStreamResponse("Preload is the ventricular volume."));
  conversationsMock.mockResolvedValue({ conversations: [] });
  localStorage.removeItem("bsa_maia_messages");
});

describe("useMaiaPageContext lifecycle", () => {
  function ContextReader() {
    const { pageContext } = useMaia();
    return <div data-testid="ctx">{pageContext ?? "NONE"}</div>;
  }

  function PageWithContext({ ctx }: { ctx: string }) {
    useMaiaPageContext(ctx);
    return <div>page</div>;
  }

  it("sets page context on mount and clears it on unmount", async () => {
    function Harness({ mounted }: { mounted: boolean }) {
      return (
        <MaiaProvider>
          <ContextReader />
          {mounted && <PageWithContext ctx="Looking at heart failure" />}
        </MaiaProvider>
      );
    }

    const { rerender } = render(<Harness mounted={true} />);

    // On mount the page registers its context.
    await waitFor(() =>
      expect(screen.getByTestId("ctx")).toHaveTextContent("Looking at heart failure"),
    );

    // Unmounting the page must clear the shared context so MAIA never pulls stale data.
    rerender(<Harness mounted={false} />);
    await waitFor(() => expect(screen.getByTestId("ctx")).toHaveTextContent("NONE"));
  });
});

describe("shared conversation state", () => {
  // Renders the floating window (always mounted, app-wide) alongside a router so
  // "Expand" can navigate to the dedicated /maia page — mirroring the real app.
  function App() {
    return (
      <MemoryRouter initialEntries={["/nclex"]}>
        <MaiaProvider>
          <MaiaFloatingWindow />
          <Routes>
            <Route path="/nclex" element={<div>nclex page</div>} />
            <Route path="/maia" element={<MaiaPage />} />
          </Routes>
        </MaiaProvider>
      </MemoryRouter>
    );
  }

  function IllustrationHarness() {
    const { messages, requestIllustration, cancelIllustration, retryIllustration } = useMaia();
    const blocks = messages.slice().reverse().find(message => message.blocks?.length)?.blocks ?? [];
    return (
      <>
        <button type="button" onClick={() => requestIllustration("Show preload")}>Start illustration</button>
        <MaiaMessageRenderer
          blocks={blocks}
          onIllustrationCancel={cancelIllustration}
          onIllustrationRetry={retryIllustration}
        />
      </>
    );
  }

  function makeConversationSummary(id: string): MaiaConversationSummary {
    return {
      id,
      title: "Delayed chat",
      createdAt: "2026-09-15T00:00:00.000Z",
      updatedAt: "2026-09-15T00:00:00.000Z",
      settings: {
        studyMode: false,
        sourceMode: "general",
        excludedFileIds: [],
        coach: null,
        learningState: {},
      },
    };
  }

  it("persists messages from the floating window into the /maia page across Expand", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Open the floating window from the bubble.
    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));

    // Send a question through the floating window.
    const textarea = screen.getByPlaceholderText(/ask maia a question/i);
    await user.type(textarea, "Explain preload");
    await user.keyboard("{Enter}");

    // The user message and the streamed assistant reply appear in the floating window.
    await waitFor(() => expect(screen.getByText("Explain preload")).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByText(/preload is the ventricular volume/i)).toBeInTheDocument(),
    );

    // Expand to the full page. Conversation state lives in the shared provider, so
    // the same messages must be present on the /maia page.
    await user.click(screen.getByTitle(/open full maia page/i));

    // The /maia page is now rendered (its footer disclaimer is unique to it).
    await waitFor(() =>
      expect(screen.getByText(/maia can make mistakes/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText("nclex page")).not.toBeInTheDocument();
    expect(screen.getByText("Explain preload")).toBeInTheDocument();
    expect(screen.getByText(/preload is the ventricular volume/i)).toBeInTheDocument();

    // Exactly one conversation was driven — the state was shared, not duplicated.
    expect(chatMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: "typed prompts", prompt: "Explain preload", starter: false },
    { label: "quick starters", prompt: "Quiz me on beta-blockers", starter: true },
  ])("keeps $label visible while authenticated history is still loading", async ({ prompt, starter }) => {
    authState.isAuthenticated = true;
    authState.providerPresent = true;
    const summary = makeConversationSummary("conversation-created");
    let resolveInitialList!: (value: { conversations: never[] }) => void;
    conversationsMock.mockResolvedValue({ conversations: [summary] });
    conversationsMock.mockImplementationOnce(() => new Promise((resolve) => {
      resolveInitialList = resolve;
    }));
    createConversationMock.mockResolvedValue({ conversation: summary });
    const deferred = makeDeferredStreamResponse("Delayed assistant response.");
    let chatSignal: AbortSignal | undefined;
    chatMock.mockImplementationOnce((_body: unknown, options: { signal: AbortSignal }) => {
      chatSignal = options.signal;
      return Promise.resolve(deferred.response);
    });
    conversationMock.mockResolvedValue({
      conversation: summary,
      messages: [
        { role: "user", content: prompt, studyMode: false },
        { role: "assistant", content: "Delayed assistant response.", studyMode: false },
      ],
    });

    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(conversationsMock).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));

    if (starter) {
      await user.click(screen.getByRole("button", { name: prompt }));
    } else {
      await user.type(screen.getByPlaceholderText(/ask maia a question/i), prompt);
    }
    await user.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => expect(chatMock).toHaveBeenCalledTimes(1));
    expect(screen.getByText(prompt)).toBeInTheDocument();

    // This is the stale bootstrap response. It must not clear the new
    // assistant placeholder or abort the stream that is still in progress.
    resolveInitialList({ conversations: [] });
    await waitFor(() => expect(chatSignal).toBeDefined());
    expect(chatSignal?.aborted).toBe(false);
    expect(screen.getByText(prompt)).toBeInTheDocument();

    deferred.release();
    await waitFor(() => expect(screen.getByText("Delayed assistant response.")).toBeInTheDocument());
    expect(screen.getByText(prompt)).toBeInTheDocument();
  });

  it("keeps a provider-unavailable response visible after refreshing authenticated history", async () => {
    authState.isAuthenticated = true;
    authState.providerPresent = true;
    const summary = makeConversationSummary("conversation-existing");
    conversationsMock.mockResolvedValue({ conversations: [summary] });
    conversationMock.mockResolvedValue({ conversation: summary, messages: [] });
    createConversationMock.mockResolvedValue({ conversation: summary });
    chatMock.mockResolvedValue(makeTypedStreamResponse("MAIA is temporarily unavailable — the AI integration is not configured."));

    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(conversationMock).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));
    await user.type(
      screen.getByPlaceholderText(/ask maia a question/i),
      "Explain preload",
    );
    await user.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(screen.getByText(/MAIA is temporarily unavailable/i)).toBeInTheDocument(),
    );
    expect(conversationMock).toHaveBeenCalledTimes(1);
  });

  it("clears the floating session on close and reopens blank", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));
    await user.type(screen.getByPlaceholderText(/ask maia a question/i), "Explain preload");
    await user.click(screen.getByRole("button", { name: /send message/i }));
    await waitFor(() => expect(screen.getByText(/preload is the ventricular volume/i)).toBeInTheDocument());

    await user.click(screen.getByTitle("Close"));
    expect(screen.queryByText("Explain preload")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));

    expect(screen.getByText("Ask MAIA anything")).toBeInTheDocument();
    expect(screen.queryByText("Explain preload")).not.toBeInTheDocument();
  });

  it("preserves typed blocks and citations and ignores duplicate completion events", async () => {
    const block = {
      version: 1,
      id: "maia-flashcard-1",
      state: "ready",
      kind: "flashcard",
      front: "Front",
      back: "Back",
      sourceRefs: [],
    };
    const citation = {
      id: "chunk-1",
      label: "cardiac-notes.pdf",
      pageStart: 4,
      pageEnd: 4,
    };
    const encoder = new TextEncoder();
    const payload = [
      { type: "start", version: 1, messageId: "message-1" },
      { type: "citation", version: 1, citation },
      { type: "text_delta", version: 1, content: "Typed answer." },
      { type: "block", version: 1, block },
      { type: "complete", version: 1, messageId: "message-1", blockIds: [block.id] },
      { type: "complete", version: 1, messageId: "message-1", blockIds: [block.id] },
    ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
    let sent = false;
    chatMock.mockResolvedValue({
      ok: true,
      status: 200,
      body: {
        getReader() {
          return {
            read() {
              if (sent) return Promise.resolve({ done: true, value: undefined });
              sent = true;
              return Promise.resolve({ done: false, value: encoder.encode(payload) });
            },
          };
        },
      },
    });

    function StateReader() {
      const { messages } = useMaia();
      return <output data-testid="typed-state">{JSON.stringify(messages)}</output>;
    }

    render(
      <MemoryRouter>
        <MaiaProvider>
          <MaiaFloatingWindow />
          <StateReader />
        </MaiaProvider>
      </MemoryRouter>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));
    await user.type(screen.getByPlaceholderText(/ask maia a question/i), "Make a card");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByTestId("typed-state")).toHaveTextContent("Typed answer."));
    const state = JSON.parse(screen.getByTestId("typed-state").textContent ?? "[]");
    const assistant = state.find((message: { role: string }) => message.role === "assistant");
    expect(assistant.blocks).toHaveLength(1);
    expect(assistant.citations).toHaveLength(1);
    expect(assistant.content).toBe("Typed answer.");
    expect(chatMock).toHaveBeenCalledTimes(1);
  });

  it("shows illustration loading state in the shared renderer", async () => {
    illustrationMock.mockImplementation(() => new Promise(() => undefined));
    const user = userEvent.setup();
    render(<MaiaProvider><IllustrationHarness /></MaiaProvider>);
    await user.click(screen.getByRole("button", { name: /start illustration/i }));
    expect(await screen.findByText(/creating a bounded educational illustration/i)).toBeInTheDocument();
    expect(illustrationMock).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: "Show preload" }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("supports cancellation and retry after an illustration failure", async () => {
    let attempt = 0;
    illustrationMock.mockImplementation(() => {
      attempt += 1;
      if (attempt === 1) {
        return Promise.resolve({
          ok: false,
          status: 502,
          json: async () => ({ error: "The illustration could not be generated right now." }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          block: {
            version: 1,
            id: "retry-illustration",
            state: "ready",
            kind: "illustration",
            status: "ready",
            prompt: "Show preload",
            altText: "An educational preload illustration.",
            attributionLabel: "AI-generated illustration",
            imageDataUrl: "data:image/png;base64,aGVsbG8=",
            retryable: true,
            sourceRefs: [],
          },
        }),
      });
    });
    const user = userEvent.setup();
    render(<MaiaProvider><IllustrationHarness /></MaiaProvider>);
    await user.click(screen.getByRole("button", { name: /start illustration/i }));
    expect(await screen.findByText(/could not be generated right now/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry illustration/i }));
    expect(await screen.findByText(/preload illustration/i)).toBeInTheDocument();
    expect(attempt).toBe(2);
  });

  it("marks an illustration cancelled when the student aborts it", async () => {
    illustrationMock.mockImplementation((_body: unknown, options: { signal: AbortSignal }) => (
      new Promise((_resolve, reject) => {
        options.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      })
    ));
    const user = userEvent.setup();
    render(<MaiaProvider><IllustrationHarness /></MaiaProvider>);
    await user.click(screen.getByRole("button", { name: /start illustration/i }));
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(await screen.findByText(/illustration generation was cancelled/i)).toBeInTheDocument();
  });

  it("renders and sends the proactive study coach state", async () => {
    chatMock.mockResolvedValueOnce(makeCoachStreamResponse());

    function CoachReader() {
      const { studyMode, setStudyMode, send, coach } = useMaia();
      useEffect(() => {
        if (!studyMode) setStudyMode(true);
        else send("Prepare for my exam");
      }, [studyMode, setStudyMode, send]);
      return (
        <div>
          <span>{coach?.objective ?? "waiting"}</span>
          <span>{coach?.currentStepId ?? "no-step"}</span>
        </div>
      );
    }

    render(
      <MemoryRouter>
        <MaiaProvider>
          <CoachReader />
        </MaiaProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText("Prepare for my exam")).toBeInTheDocument());
    expect(screen.getByText("learn-high-yield")).toBeInTheDocument();
    expect(chatMock).toHaveBeenCalledWith(
      expect.objectContaining({
        studyMode: true,
        sourceMode: "course",
      }),
      expect.anything(),
    );
  });
});

describe("localStorage persistence", () => {
  function MessageList() {
    const { messages } = useMaia();
    return (
      <ul>
        {messages.map((m, i) => (
          <li key={i} data-testid={`msg-${i}`}>
            {m.role}: {m.content}
          </li>
        ))}
      </ul>
    );
  }

  it("restores messages from localStorage on mount", () => {
    const stored = [
      { role: "user", content: "What is preload?", studyMode: false },
      { role: "assistant", content: "Preload is ventricular end-diastolic volume.", studyMode: false },
    ];
    localStorage.setItem("bsa_maia_messages", JSON.stringify(stored));

    render(
      <MaiaProvider>
        <MessageList />
      </MaiaProvider>,
    );

    expect(screen.getByText("user: What is preload?")).toBeInTheDocument();
    expect(screen.getByText("assistant: Preload is ventricular end-diastolic volume.")).toBeInTheDocument();
  });

  it("clears localStorage when resetConversation is called", async () => {
    const stored = [{ role: "user", content: "Hello", studyMode: false }];
    localStorage.setItem("bsa_maia_messages", JSON.stringify(stored));

    function ResetButton() {
      const { resetConversation, messages } = useMaia();
      return (
        <>
          <button onClick={resetConversation}>Reset</button>
          <span data-testid="count">{messages.length}</span>
        </>
      );
    }

    const user = userEvent.setup();
    render(
      <MaiaProvider>
        <ResetButton />
      </MaiaProvider>,
    );

    expect(screen.getByTestId("count")).toHaveTextContent("1");

    await user.click(screen.getByRole("button", { name: /reset/i }));

    expect(screen.getByTestId("count")).toHaveTextContent("0");
    expect(localStorage.getItem("bsa_maia_messages")).toBeNull();
  });
});

describe("send error recovery", () => {
  function App() {
    return (
      <MemoryRouter>
        <MaiaProvider>
          <MaiaFloatingWindow />
        </MaiaProvider>
      </MemoryRouter>
    );
  }

  async function openWindowAndTypeMessage(user: ReturnType<typeof userEvent.setup>, text: string) {
    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));
    const textarea = screen.getByPlaceholderText(/ask maia a question/i);
    await user.type(textarea, text);
  }

  it("shows the error message when the chat request rejects", async () => {
    chatMock.mockRejectedValue(new Error("Network error"));
    const user = userEvent.setup();
    render(<App />);
    await openWindowAndTypeMessage(user, "What is preload?");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByText(/Network error/i)).toBeInTheDocument());
  });

  it("shows the fallback message when the response has no body", async () => {
    chatMock.mockResolvedValue({ ok: true, status: 200, body: null });
    const user = userEvent.setup();
    render(<App />);
    await openWindowAndTypeMessage(user, "What is afterload?");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(screen.getByText(/No response body/i)).toBeInTheDocument(),
    );
  });

  it("re-enables the send button after a failed request", async () => {
    chatMock.mockRejectedValue(new Error("Network error"));
    const user = userEvent.setup();
    render(<App />);
    await openWindowAndTypeMessage(user, "What is stroke volume?");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByText(/Network error/i)).toBeInTheDocument());

    const textarea = screen.getByPlaceholderText(/ask maia a question/i);
    await user.type(textarea, "follow up question");

    const sendBtn = screen.getByRole("button", { name: /send message/i });
    expect(sendBtn).not.toBeDisabled();
  });

  it("shows a Try again button on the error bubble and clears the error on click", async () => {
    chatMock.mockRejectedValue(new Error("Network error"));
    const user = userEvent.setup();
    render(<App />);
    await openWindowAndTypeMessage(user, "What is preload?");
    await user.keyboard("{Enter}");

    const tryAgain = await screen.findByRole("button", { name: /try again/i });
    await user.click(tryAgain);

    // The error bubble is removed and the student can type a new message.
    expect(screen.queryByText(/Network error/i)).not.toBeInTheDocument();
    const textarea = screen.getByPlaceholderText(/ask maia a question/i);
    await user.type(textarea, "second attempt");
    expect(screen.getByRole("button", { name: /send message/i })).not.toBeDisabled();
  });

  it("shows a timeout message when the request aborts", async () => {
    chatMock.mockRejectedValue(new DOMException("Aborted", "AbortError"));
    const user = userEvent.setup();
    render(<App />);
    await openWindowAndTypeMessage(user, "What is preload?");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(screen.getByText(/MAIA took too long to respond/i)).toBeInTheDocument(),
    );
  });

});

describe("MaiaFloatingWindow provider safety", () => {
  it("renders without throwing when wrapped in MaiaProvider", () => {
    expect(() =>
      render(
        <MemoryRouter>
          <MaiaProvider>
            <MaiaFloatingWindow />
          </MaiaProvider>
        </MemoryRouter>,
      ),
    ).not.toThrow();

    expect(screen.getByRole("button", { name: /open maia ai tutor/i })).toBeInTheDocument();
  });

  it("throws a clear error when used outside a MaiaProvider", () => {
    // Silence the expected React error boundary noise for this negative test.
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <MemoryRouter>
          <MaiaFloatingWindow />
        </MemoryRouter>,
      ),
    ).toThrow(/useMaia must be used within a MaiaProvider/);
    spy.mockRestore();
  });
});
