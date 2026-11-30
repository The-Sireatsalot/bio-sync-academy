import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import NclexPage from "./NclexPage";

const {
  mockUseAuth,
  mockQuestion,
  mockStats,
  mockFiles,
  mockGenerated,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockQuestion: vi.fn(),
  mockStats: vi.fn(),
  mockFiles: vi.fn(),
  mockGenerated: vi.fn(),
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../contexts/MaiaContext", () => ({
  useMaiaPageContext: () => {},
}));

vi.mock("../components/PageMeta", () => ({ default: () => null }));

vi.mock("../components/nclex/QuestionRenderer", () => ({
  default: ({ question }: { question: { id: string } }) => (
    <div data-testid="question-renderer">{question.id}</div>
  ),
}));

vi.mock("sonner", () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../lib/api", () => {
  class ApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  }

  return {
    ApiError,
    api: {
      nclex: {
        stats: (...args: unknown[]) => mockStats(...args),
        question: (...args: unknown[]) => mockQuestion(...args),
        generated: (...args: unknown[]) => mockGenerated(...args),
        fileCounts: vi.fn(),
        rateQuestion: vi.fn(),
        breakdown: vi.fn(),
      },
      files: {
        list: (...args: unknown[]) => mockFiles(...args),
      },
      review: {
        grade: vi.fn(),
      },
    },
  };
});

import { ApiError } from "../lib/api";

const QUESTION = {
  id: "nclex-test-question",
  type: "multiple-choice",
  category: "pharmacology",
  difficulty: "medium",
  stem: "Which assessment finding requires immediate follow-up?",
  options: ["Finding A", "Finding B"],
  rationale: "Finding B indicates an urgent change.",
};

function authState(loading: boolean) {
  return {
    user: {
      id: "student-1",
      name: "Student",
      email: "student@example.com",
      plan: "free",
      avatar: null,
    },
    loading,
    // Clerk can expose the user before its first getToken() call settles.
    isAuthenticated: true,
    login: vi.fn(),
    loginDev: vi.fn(),
    logout: vi.fn(),
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderPage(client = makeQueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/nclex"]}>
        <NclexPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mockStats.mockResolvedValue({ total: 1 });
  mockFiles.mockResolvedValue({ files: [] });
  mockGenerated.mockResolvedValue({ questions: [], limit: 20, offset: 0, hasMore: false });
});

describe("NclexPage authenticated question lifecycle", () => {
  it("waits for auth initialization before requesting a question", async () => {
    mockUseAuth.mockReturnValue(authState(true));
    mockQuestion.mockResolvedValue(QUESTION);

    const client = makeQueryClient();
    const { rerender } = renderPage(client);

    expect(screen.getByText("Preparing your secure session...")).toBeInTheDocument();
    expect(mockQuestion).not.toHaveBeenCalled();

    mockUseAuth.mockReturnValue(authState(false));
    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/nclex"]}>
          <NclexPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(QUESTION.stem)).toBeInTheDocument();
    expect(mockQuestion).toHaveBeenCalledTimes(1);
  });

  it("shows an auth-specific request error and recovers via Retry", async () => {
    mockUseAuth.mockReturnValue(authState(false));
    mockQuestion
      .mockRejectedValueOnce(new ApiError(401, "Authentication required"))
      .mockResolvedValueOnce(QUESTION);

    renderPage();

    expect(await screen.findByText("We couldn't load a question")).toBeInTheDocument();
    expect(screen.getByText("Your sign-in session is still connecting. Retry in a moment.")).toBeInTheDocument();
    expect(screen.queryByText(/Try a different category or difficulty/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText(QUESTION.stem)).toBeInTheDocument();
    expect(mockQuestion).toHaveBeenCalledTimes(2);
  });

  it("keeps a legitimate no-match response separate from request failures", async () => {
    mockUseAuth.mockReturnValue(authState(false));
    mockQuestion.mockResolvedValue({ exhausted: true, noMatch: true });

    renderPage();

    expect(await screen.findByText("No questions match this filter")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("We couldn't load a question")).not.toBeInTheDocument();
    });
  });

  it("keeps a loaded question visible if a manual refetch fails", async () => {
    mockUseAuth.mockReturnValue(authState(false));
    mockQuestion
      .mockResolvedValueOnce(QUESTION)
      .mockRejectedValueOnce(new ApiError(503, "Service unavailable"));

    renderPage();

    expect(await screen.findByText(QUESTION.stem)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reset Session" }));
    await waitFor(() => expect(mockQuestion).toHaveBeenCalledTimes(2));

    expect(screen.getByText(QUESTION.stem)).toBeInTheDocument();
    expect(screen.queryByText("We couldn't load a question")).not.toBeInTheDocument();
  });

  it("keeps an exhausted-bank response distinct from request failures", async () => {
    mockUseAuth.mockReturnValue(authState(false));
    mockQuestion.mockResolvedValue({ exhausted: true });

    renderPage();

    expect(await screen.findByText(/You've seen all/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Over" })).toBeInTheDocument();
    expect(screen.queryByText("We couldn't load a question")).not.toBeInTheDocument();
  });

  it("shows generated-question metadata and replays a selected question", async () => {
    mockUseAuth.mockReturnValue(authState(false));
    mockQuestion.mockResolvedValue(QUESTION);
    mockGenerated.mockResolvedValue({
      questions: [{
        ...QUESTION,
        id: "generated-1",
        type: "select-all",
        difficulty: "hard",
        createdAt: "2026-08-20T12:00:00.000Z",
      }],
      limit: 20,
      offset: 0,
      hasMore: false,
    });

    renderPage();

    expect(await screen.findByText("Created Aug 20, 2026")).toBeInTheDocument();
    expect(screen.getByText("Select All That Apply")).toBeInTheDocument();
    expect(screen.getByText("hard")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^Practice$/ }));

    await waitFor(() => {
      expect(mockQuestion).toHaveBeenLastCalledWith(expect.objectContaining({
        onlyIds: ["generated-1"],
        generatedOnly: false,
      }));
    });
  });

  it("filters practice to the student's generated bank", async () => {
    mockUseAuth.mockReturnValue(authState(false));
    mockQuestion.mockResolvedValue(QUESTION);
    mockGenerated.mockResolvedValue({
      questions: [{ ...QUESTION, id: "generated-1", createdAt: "2026-08-20T12:00:00.000Z" }],
      limit: 20,
      offset: 0,
      hasMore: false,
    });

    renderPage();
    await screen.findByText("Created Aug 20, 2026");
    await userEvent.click(screen.getByRole("button", { name: /My Generated Questions/ }));

    await waitFor(() => {
      expect(mockQuestion).toHaveBeenLastCalledWith(expect.objectContaining({
        generatedOnly: true,
        onlyIds: undefined,
      }));
    });
  });
});