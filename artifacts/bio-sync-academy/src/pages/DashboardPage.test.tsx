import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { apiMock } = vi.hoisted(() => {
  const quiz = vi.fn().mockImplementation(async () => {
    const date = new Date().toISOString().slice(0, 10);
    return {
      date,
      questions: [{
        id: `question-${date}`,
        type: "multiple-choice",
        category: "Fundamentals",
        difficulty: "medium",
        stem: `Question ${date}`,
        options: ["A. Correct", "B. Incorrect"],
        rationale: "Review the key concept.",
      }],
    };
  });

  return {
    apiMock: {
      config: {
        features: vi.fn().mockResolvedValue({ pathwaysPublic: false }),
      },
      pathways: {
        list: vi.fn().mockResolvedValue({ pathways: [] }),
        progress: vi.fn(),
        get: vi.fn(),
      },
      review: {
        due: vi.fn().mockResolvedValue({ items: [] }),
        summary: vi.fn().mockResolvedValue({ currentStreak: 3, longestStreak: 5 }),
      },
      dashboard: {
        miniQuiz: quiz,
        quizHistory: vi.fn().mockResolvedValue({ scores: [], avg7: null }),
        stats: vi.fn().mockResolvedValue({ totalReviewed: 12 }),
        saveScore: vi.fn().mockResolvedValue({ ok: true }),
      },
      drugs: {
        list: vi.fn().mockResolvedValue([
          { id: "drug-a", genericName: "Drug A" },
          { id: "drug-b", genericName: "Drug B" },
        ]),
      },
      drugFacts: { get: vi.fn() },
      news: {
        nursing: vi.fn().mockImplementation(async () => ({
          headlines: [{
            title: "Fresh nursing headline",
            description: "A current nursing update.",
            url: "https://example.com/fresh",
            imageUrl: null,
            source: "ANA",
            publishedAt: null,
          }],
          date: new Date().toISOString().slice(0, 10),
          isStale: false,
        })),
        summarize: vi.fn(),
      },
      nclex: { gradeAnswer: vi.fn().mockResolvedValue({ correct: true, correctAnswer: "A" }) },
    },
  };
});

vi.mock("../components/PageMeta", () => ({ default: () => null }));
vi.mock("../components/study/SaveButton", () => ({ default: () => null }));
vi.mock("../components/study/MyLibrarySection", () => ({ default: () => null }));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "dashboard-user", name: "Dashboard Student" },
  }),
}));
vi.mock("../contexts/MaiaContext", () => ({
  useMaia: () => ({
    send: vi.fn(),
    messages: [],
    isStreaming: false,
  }),
}));
vi.mock("../lib/api", () => ({ api: apiMock }));

import { DashboardPage } from "./HomePage";

function DashboardHarness() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => navigate("/other")}>Leave Dashboard</button>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/other" element={<button onClick={() => navigate("/dashboard")}>Return Dashboard</button>} />
      </Routes>
    </>
  );
}

describe("DashboardPage daily rollover", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date("2026-09-24T23:59:30.000Z"),
      toFake: ["Date", "setTimeout", "clearTimeout"],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("refreshes daily sections, resets quiz interaction, and survives navigation across UTC midnight", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(["mini-quiz", "2026-09-24"], {
      date: "2026-09-24",
      questions: [{
        id: "question-2026-09-24",
        type: "multiple-choice",
        category: "Fundamentals",
        difficulty: "medium",
        stem: "Question 2026-09-24",
        options: ["A. Correct", "B. Incorrect"],
        rationale: "Review the key concept.",
      }],
    }, { updatedAt: 0 });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <DashboardHarness />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await act(async () => {
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
        vi.advanceTimersByTime(1);
      }
    });
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    await act(async () => {
      queryClient.setQueryData(["mini-quiz", "2026-09-24"], {
        date: "2026-09-24",
        questions: [{
          id: "question-2026-09-24",
          type: "multiple-choice",
          category: "Fundamentals",
          difficulty: "medium",
          stem: "Question 2026-09-24",
          options: ["A. Correct", "B. Incorrect"],
          rationale: "Review the key concept.",
        }],
      });
      await Promise.resolve();
    });

    expect(screen.getByText("Drug A")).toBeInTheDocument();
    expect(screen.getByText("Tracheostomy care")).toBeInTheDocument();
    expect(screen.getByText("Fresh nursing headline")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Take Quiz" }));
      await Promise.resolve();
    });
    expect(screen.getByText("Question 2026-09-24")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "A. Correct" }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("Correct!")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(31_000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Drug B")).toBeInTheDocument();
    expect(screen.getByText("Blood transfusion safety checks")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take Quiz" })).toBeInTheDocument();
    expect(apiMock.dashboard.miniQuiz).toHaveBeenCalledTimes(2);
    expect(apiMock.news.nursing).toHaveBeenCalledTimes(2);
    expect(apiMock.review.due).toHaveBeenCalledTimes(2);
    expect(apiMock.dashboard.quizHistory).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Leave Dashboard" }));
    fireEvent.click(screen.getByRole("button", { name: "Return Dashboard" }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole("button", { name: "Take Quiz" }));
    expect(screen.getByText("Question 2026-09-25")).toBeInTheDocument();

    queryClient.clear();
  });

  it("replaces pathway dashboard cards with cheat-sheet hubs and keeps the review queue", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("Cheat Sheet Hubs")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Pharmacology/ })).toHaveAttribute("href", "/pharmacology");
    expect(screen.getByRole("heading", { name: /Review Queue/ })).toBeInTheDocument();
    expect(screen.queryByText("Module of the Day")).not.toBeInTheDocument();
    expect(screen.queryByText("Pathway completion")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "NCLEX Pathways" })).not.toBeInTheDocument();
  });
});