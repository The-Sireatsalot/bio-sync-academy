/**
 * PathwayPlayerPage — step-type render tests
 *
 * Renders PathwayPlayerPage with a two-step fixture pathway for each of the
 * eleven stone types (the step under test is first; a trailing dummy lesson
 * ensures isLastStep=false so the navigation bar shows "Forward"/"Got it"
 * rather than "Finish").
 *
 * Each test verifies:
 *   1. The step-specific content is visible after opening the content panel.
 *   2. The Forward / "Got it" button is immediately enabled for auto-complete
 *      types (lesson, summary, mnemonic, flashcard) and disabled until the
 *      student answers interactive types.
 *   3. The null-content summary fallback message renders correctly.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PathwayPlayerPage from "./PathwayPlayerPage";

// ── Module mocks ──────────────────────────────────────────────────────────────

// react-router-dom: fix useParams so the page always has a stable id.
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useParams: () => ({ id: "test-pathway-id" }),
  };
});

// MAIA context — no-op; the page only registers a context string.
vi.mock("../contexts/MaiaContext", () => ({
  useMaiaPageContext: () => {},
}));

// PageMeta — no-op.
vi.mock("../components/PageMeta", () => ({ default: () => null }));

// Sonner — avoid real toasts in tests.
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// Heavy child components that are not under test.
// ProblemCard is given a submit button so tests can trigger onSubmit
// without needing to reproduce the real card's internal form logic.
vi.mock("../components/medmath/ProblemCard", () => ({
  default: ({
    stem,
    onSubmit,
  }: {
    stem: string;
    onSubmit?: (answer: string) => Promise<void>;
  }) => (
    <div data-testid="problem-card">
      {stem}
      <button
        data-testid="med-math-submit"
        onClick={() => onSubmit?.("test-answer")}
      >
        Submit Med Math
      </button>
    </div>
  ),
}));
vi.mock("../components/study/FlashcardDrill", () => ({
  default: () => <div>FlashcardDrill</div>,
}));
vi.mock("../components/study/ExtraPracticeDrill", () => ({
  default: () => <div>ExtraPracticeDrill</div>,
}));
vi.mock("../components/ReadAloudBar", () => ({ default: () => null }));
vi.mock("../components/CompletionCertificate", () => ({ default: () => null }));
vi.mock("../lib/stripMarkdown", () => ({ stripMarkdown: (t: string) => t }));

// Hooks that hit the server / complex state.
vi.mock("../hooks/useReadAloud", () => ({ useReadAloud: () => ({}) }));
vi.mock("../hooks/useExtraPractice", () => ({
  useExtraPractice: () => ({
    hasContent: false,
    flashcards: [],
    questions: [],
    generate: vi.fn(),
    generating: false,
    isLoading: false,
  }),
}));

// Flashcard decks stub — no decks needed in these tests.
vi.mock("../data/flashcardDecks", () => ({ DECKS: [] }));

// ── Controllable API mock ─────────────────────────────────────────────────────

let mockGetPathway = vi.fn();
const mockGetProgress = vi.fn();
const mockUpdateProgress = vi.fn();
const mockReviewGrade = vi.fn();
const mockGradePathwayStep = vi.fn();

vi.mock("../lib/api", () => ({
  api: {
    pathways: {
      get: (...a: unknown[]) => mockGetPathway(...a),
      progress: (...a: unknown[]) => mockGetProgress(...a),
      updateProgress: (...a: unknown[]) => mockUpdateProgress(...a),
      share: vi.fn(),
    },
    review: {
      grade: (...a: unknown[]) => mockReviewGrade(...a),
    },
    medMath: {
      gradePathwayStep: (...a: unknown[]) => mockGradePathwayStep(...a),
    },
  },
}));

// ── Test helpers ──────────────────────────────────────────────────────────────

/** Trailing dummy step so the step under test is never isLastStep. */
const DUMMY_STEP = {
  id: "dummy-step",
  type: "lesson" as const,
  title: "Dummy Trailing Lesson",
  content: "Placeholder.",
};

/**
 * Build a pathway whose first module contains:
 *   [targetStep, DUMMY_STEP]
 *
 * Having two steps ensures isLastStep=false for the target, so navigation
 * renders "Forward" / "Got it" rather than "Finish".
 */
function makePathway(step: Record<string, unknown>) {
  return {
    id: "test-pathway-id",
    title: "Test Pathway",
    description: "A test pathway",
    status: "draft",
    userId: "user-1",
    modules: [
      {
        id: "mod-1",
        title: "Module 1",
        minQuizScore: 70,
        steps: [{ ...step }, DUMMY_STEP],
      },
    ],
  };
}

/** Progress with both steps uncompleted; first module always unlocked. */
const EMPTY_PROGRESS = {
  completedSteps: [],
  moduleScores: {},
  unlockedModules: ["mod-1"],
};

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderPage() {
  return render(
    <QueryClientProvider client={makeQueryClient()}>
      <MemoryRouter initialEntries={["/pathways/test-pathway-id"]}>
        <PathwayPlayerPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * Wait for the stone trail to contain a button for `stepTitle`, then click it
 * to open the content view.
 */
async function openContentView(stepTitle: string) {
  const stone = await screen.findByTitle(stepTitle);
  await userEvent.click(stone);
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mockGetProgress.mockResolvedValue(EMPTY_PROGRESS);
  mockUpdateProgress.mockResolvedValue({});
  mockReviewGrade.mockResolvedValue({});
  mockGradePathwayStep.mockResolvedValue({
    correct: true,
    correctAnswer: 125,
    unit: "mL/hr",
    steps: [],
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// lesson
// ─────────────────────────────────────────────────────────────────────────────

describe("lesson step", () => {
  it("renders lesson content and shows an immediately enabled Forward button", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-lesson",
        type: "lesson",
        title: "Intro to Pharmacokinetics",
        content: "# Overview\nDrugs move through the body in four phases.",
      }),
    );

    renderPage();
    await openContentView("Intro to Pharmacokinetics");

    // Content renders
    expect(await screen.findByText(/Overview/)).toBeInTheDocument();
    expect(screen.getByText(/Drugs move through the body in four phases/)).toBeInTheDocument();

    // Forward button is enabled immediately for lessons (no answer required)
    const fwd = screen.getByRole("button", { name: /Forward/i });
    expect(fwd).not.toBeDisabled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// summary
// ─────────────────────────────────────────────────────────────────────────────

describe("summary step", () => {
  it("renders summary content and shows an immediately enabled 'Got it' button", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-summary",
        type: "summary",
        title: "Key Takeaways",
        content:
          "- **Remember:** absorption happens in the small intestine\n- Half-life determines dosing frequency",
      }),
    );

    renderPage();
    await openContentView("Key Takeaways");

    expect(
      await screen.findByText(/absorption happens in the small intestine/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Half-life determines dosing frequency/)).toBeInTheDocument();

    const gotIt = screen.getByRole("button", { name: /Got it/i });
    expect(gotIt).not.toBeDisabled();
  });

  it("renders fallback message for a null-content summary and still enables 'Got it'", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-summary-null",
        type: "summary",
        title: "Empty Summary",
        content: null,
      }),
    );

    renderPage();
    await openContentView("Empty Summary");

    expect(
      await screen.findByText(/Key Takeaways not available for this step/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/you can still continue/i)).toBeInTheDocument();

    const gotIt = screen.getByRole("button", { name: /Got it/i });
    expect(gotIt).not.toBeDisabled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// mnemonic
// ─────────────────────────────────────────────────────────────────────────────

describe("mnemonic step", () => {
  it("renders mnemonic content and shows an immediately enabled 'Got it' button", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-mnemonic",
        type: "mnemonic",
        title: "ADME Mnemonic",
        content: "Absorption, Distribution, Metabolism, Excretion",
      }),
    );

    renderPage();
    await openContentView("ADME Mnemonic");

    expect(
      await screen.findByText(/Absorption, Distribution, Metabolism, Excretion/),
    ).toBeInTheDocument();

    const gotIt = screen.getByRole("button", { name: /Got it/i });
    expect(gotIt).not.toBeDisabled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// flashcard
// ─────────────────────────────────────────────────────────────────────────────

describe("flashcard step", () => {
  it("shows card front and an immediately enabled Forward button; flipping reveals the back", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-flashcard",
        type: "flashcard",
        title: "Half-Life Card",
        content: "What is half-life?",
        metadata: { back: "Time for drug concentration to halve." },
      }),
    );

    renderPage();
    await openContentView("Half-Life Card");

    // Front is visible
    expect(await screen.findByText("What is half-life?")).toBeInTheDocument();
    expect(screen.getByText(/Tap to reveal answer/i)).toBeInTheDocument();

    // Forward is enabled immediately — flashcard auto-completes on flip
    const fwd = screen.getByRole("button", { name: /Forward/i });
    expect(fwd).not.toBeDisabled();

    // Clicking the card flips it and reveals the back
    const flipBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Tap to reveal answer"),
    )!;
    await userEvent.click(flipBtn);

    expect(
      await screen.findByText("Time for drug concentration to halve."),
    ).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// quiz
// ─────────────────────────────────────────────────────────────────────────────

describe("quiz step", () => {
  it("renders question + options; Forward is disabled, then enabled after answering", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-quiz",
        type: "quiz",
        title: "Beta Blocker Quiz",
        question: "Which drug class ends in -olol?",
        options: ["ACE inhibitors", "Beta blockers", "Calcium channel blockers"],
        correct: 1,
        explanation: "Beta blockers share the -olol suffix.",
      }),
    );

    renderPage();
    await openContentView("Beta Blocker Quiz");

    expect(await screen.findByText("Which drug class ends in -olol?")).toBeInTheDocument();
    expect(screen.getByText("ACE inhibitors")).toBeInTheDocument();
    expect(screen.getByText("Beta blockers")).toBeInTheDocument();

    // Forward is disabled before any answer
    expect(
      screen.getByRole("button", { name: /Forward/i }),
    ).toBeDisabled();

    // Click the correct option
    const correctBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Beta blockers"),
    )!;
    await userEvent.click(correctBtn);

    // Forward becomes enabled
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );

    // Explanation appears
    expect(screen.getByText("Beta blockers share the -olol suffix.")).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// checkpoint
// ─────────────────────────────────────────────────────────────────────────────

describe("checkpoint step", () => {
  it("renders question + options; Forward is disabled, then enabled after answering", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-checkpoint",
        type: "checkpoint",
        title: "Module Checkpoint",
        question: "Which route has the fastest onset?",
        options: ["Oral", "Subcutaneous", "Intravenous", "Transdermal"],
        correct: 2,
      }),
    );

    renderPage();
    await openContentView("Module Checkpoint");

    expect(
      await screen.findByText("Which route has the fastest onset?"),
    ).toBeInTheDocument();

    expect(screen.getByRole("button", { name: /Forward/i })).toBeDisabled();

    const ivBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Intravenous"),
    )!;
    await userEvent.click(ivBtn);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// true_false
// ─────────────────────────────────────────────────────────────────────────────

describe("true_false step", () => {
  it("renders True/False buttons; Forward is disabled, then enabled after answering", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-tf",
        type: "true_false",
        title: "T/F: Aspirin",
        question: "Aspirin is a COX inhibitor.",
        options: ["True", "False"],
        correct: 0,
        explanation: "Aspirin irreversibly inhibits COX-1 and COX-2.",
      }),
    );

    renderPage();
    await openContentView("T/F: Aspirin");

    expect(await screen.findByText("Aspirin is a COX inhibitor.")).toBeInTheDocument();

    // Both True / False buttons are rendered
    const trueBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "True",
    )!;
    const falseBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "False",
    )!;
    expect(trueBtn).toBeInTheDocument();
    expect(falseBtn).toBeInTheDocument();

    // Forward is disabled before answering
    expect(screen.getByRole("button", { name: /Forward/i })).toBeDisabled();

    await userEvent.click(trueBtn);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );

    // Explanation appears
    expect(
      screen.getByText("Aspirin irreversibly inhibits COX-1 and COX-2."),
    ).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// fill_blank
// ─────────────────────────────────────────────────────────────────────────────

describe("fill_blank step", () => {
  it("renders prompt + text input; Forward is disabled, then enabled after submission", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-fill",
        type: "fill_blank",
        title: "Fill the Blank",
        question: "The antidote for acetaminophen overdose is ___.",
        metadata: { answer: "acetylcysteine" },
      }),
    );

    renderPage();
    await openContentView("Fill the Blank");

    expect(
      await screen.findByText("The antidote for acetaminophen overdose is ___."),
    ).toBeInTheDocument();

    // Input and Submit button are rendered
    const input = screen.getByPlaceholderText(/Type your answer/i);
    expect(input).toBeInTheDocument();

    // Forward is disabled before submission
    expect(screen.getByRole("button", { name: /Forward/i })).toBeDisabled();

    // Type and submit the answer
    await userEvent.type(input, "acetylcysteine");
    const submitBtn = screen.getByRole("button", { name: /^Submit$/i });
    await userEvent.click(submitBtn);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// drag_drop
// ─────────────────────────────────────────────────────────────────────────────

describe("drag_drop step", () => {
  it("renders left/right pair columns; Forward is disabled until all pairs are matched", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-drag",
        type: "drag_drop",
        title: "Match the Drug Classes",
        question: "Match each drug to its class.",
        metadata: {
          pairs: [
            { left: "Metoprolol", right: "Beta blocker" },
            { left: "Lisinopril", right: "ACE inhibitor" },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Match the Drug Classes");

    expect(await screen.findByText("Match each drug to its class.")).toBeInTheDocument();
    expect(screen.getByText("Metoprolol")).toBeInTheDocument();
    expect(screen.getByText("Lisinopril")).toBeInTheDocument();
    expect(screen.getByText("Beta blocker")).toBeInTheDocument();
    expect(screen.getByText("ACE inhibitor")).toBeInTheDocument();

    // Forward is disabled before all pairs are matched
    expect(screen.getByRole("button", { name: /Forward/i })).toBeDisabled();

    // Match Metoprolol → Beta blocker
    const metoBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Metoprolol",
    )!;
    await userEvent.click(metoBtn);
    const betaBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Beta blocker",
    )!;
    await userEvent.click(betaBtn);

    // Match Lisinopril → ACE inhibitor
    const lisBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Lisinopril",
    )!;
    await userEvent.click(lisBtn);
    const aceBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "ACE inhibitor",
    )!;
    await userEvent.click(aceBtn);

    // Forward becomes enabled once all pairs are matched
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// case_study
// ─────────────────────────────────────────────────────────────────────────────

describe("case_study step", () => {
  it("renders scenario + sub-questions; Forward is disabled until all sub-questions are answered", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-case",
        type: "case_study",
        title: "Case: Chest Pain",
        content: "A 55-year-old male presents with crushing chest pain.",
        metadata: {
          questions: [
            {
              question: "What is the priority assessment?",
              options: [
                "Check blood pressure",
                "Obtain 12-lead ECG",
                "Administer aspirin",
                "Start IV access",
              ],
              correct: 1,
            },
            {
              question: "Which medication should be given first?",
              options: ["Morphine", "Nitroglycerin", "Aspirin", "Metoprolol"],
              correct: 2,
            },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Case: Chest Pain");

    // Scenario text renders
    expect(
      await screen.findByText("A 55-year-old male presents with crushing chest pain."),
    ).toBeInTheDocument();

    // First sub-question renders
    expect(screen.getByText("What is the priority assessment?")).toBeInTheDocument();
    expect(screen.getByText("Obtain 12-lead ECG")).toBeInTheDocument();

    // Forward is disabled before the case is complete
    expect(screen.getByRole("button", { name: /Forward/i })).toBeDisabled();

    // Answer first sub-question
    const ecgBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Obtain 12-lead ECG"),
    )!;
    await userEvent.click(ecgBtn);

    // Second sub-question appears after the 800 ms inter-question delay
    await waitFor(
      () =>
        expect(screen.getByText("Which medication should be given first?")).toBeInTheDocument(),
      { timeout: 2000 },
    );

    // Answer second sub-question
    const aspirinBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Aspirin"),
    )!;
    await userEvent.click(aspirinBtn);

    // Forward becomes enabled after all sub-questions are answered
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );

    // Completion summary panel is visible
    expect(screen.getByText(/Case complete/i)).toBeInTheDocument();
  });

  it("shows the student's own selected answer for each sub-question, both right and wrong", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-case-review",
        type: "case_study",
        title: "Case: Review Answers",
        content: "A patient presents with chest pain.",
        metadata: {
          questions: [
            {
              question: "Priority action?",
              options: ["Check BP", "Obtain ECG", "Give aspirin"],
              correct: 1,
            },
            {
              question: "Next medication?",
              options: ["Morphine", "Nitroglycerin", "Aspirin"],
              correct: 2,
            },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Case: Review Answers");

    // Answer first sub-question correctly (Obtain ECG)
    const ecgBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Obtain ECG"),
    )!;
    await userEvent.click(ecgBtn);

    await waitFor(
      () => expect(screen.getByText("Next medication?")).toBeInTheDocument(),
      { timeout: 2000 },
    );

    // Answer second sub-question incorrectly (Morphine, correct is Aspirin)
    const morphineBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Morphine"),
    )!;
    await userEvent.click(morphineBtn);

    await waitFor(() => expect(screen.getByText(/Case complete/i)).toBeInTheDocument());

    // Correct sub-question shows the student's own pick
    expect(screen.getByText(/Your answer: Obtain ECG/)).toBeInTheDocument();
    // Wrong sub-question shows both what the student picked and the correct answer
    expect(screen.getByText(/Your answer: Morphine/)).toBeInTheDocument();
    expect(screen.getByText(/Correct answer: Aspirin/)).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// challenge
// ─────────────────────────────────────────────────────────────────────────────

describe("challenge step", () => {
  it("renders question + countdown badge; Forward is disabled then enabled after answering", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-challenge",
        type: "challenge",
        title: "Speed Round",
        question: "What is the antidote for heparin overdose?",
        options: [
          "Vitamin K",
          "Protamine sulfate",
          "Fresh frozen plasma",
          "Phytonadione",
        ],
        correct: 1,
        metadata: { timeLimit: 120 }, // long enough that the countdown won't expire
      }),
    );

    renderPage();
    await openContentView("Speed Round");

    expect(
      await screen.findByText("What is the antidote for heparin overdose?"),
    ).toBeInTheDocument();

    // Timer countdown badge is visible
    expect(screen.getByText(/\d+s remaining/i)).toBeInTheDocument();

    // Forward is disabled before answering
    expect(screen.getByRole("button", { name: /Forward/i })).toBeDisabled();

    // Click the correct answer
    const correctBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Protamine sulfate"),
    )!;
    await userEvent.click(correctBtn);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Forward/i })).not.toBeDisabled(),
    );
  });
});

// =============================================================================
// Progress mutation integration tests
// =============================================================================
//
// Each suite exercises the full interaction path for a step type and asserts:
//   1. mockUpdateProgress is called with the expected (pathwayId, stepId, { correct }) args.
//   2. mockReviewGrade (SRS enqueueSrs) is called with the expected kind/grade
//      for types that feed the SRS queue.
//
// Types that call enqueueSrs: quiz, checkpoint, true_false, challenge (kind=question),
//                              fill_blank (kind=fill_blank), flashcard (kind=flashcard).
// Types that do NOT call enqueueSrs: lesson, summary, mnemonic, drag_drop, case_study.
// =============================================================================

// ── lesson ──────────────────────────────────────────────────────────────────

describe("progressMutation — lesson continue", () => {
  it("calls updateProgress (correct=undefined) when Forward is clicked", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-lesson-pm",
        type: "lesson",
        title: "Lesson Mutation Test",
        content: "Some content.",
      }),
    );

    renderPage();
    await openContentView("Lesson Mutation Test");

    const fwd = await screen.findByRole("button", { name: /Forward/i });
    await userEvent.click(fwd);

    await waitFor(() => expect(mockUpdateProgress).toHaveBeenCalledTimes(1));
    expect(mockUpdateProgress).toHaveBeenCalledWith(
      "test-pathway-id",
      "step-lesson-pm",
      { correct: undefined },
    );
    // No SRS for lessons
    expect(mockReviewGrade).not.toHaveBeenCalled();
  });
});

// ── summary ──────────────────────────────────────────────────────────────────

describe("progressMutation — summary continue", () => {
  it("calls updateProgress (correct=undefined) when Got it is clicked", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-summary-pm",
        type: "summary",
        title: "Summary Mutation Test",
        content: "Key points.",
      }),
    );

    renderPage();
    await openContentView("Summary Mutation Test");

    const gotIt = await screen.findByRole("button", { name: /Got it/i });
    await userEvent.click(gotIt);

    await waitFor(() => expect(mockUpdateProgress).toHaveBeenCalledTimes(1));
    expect(mockUpdateProgress).toHaveBeenCalledWith(
      "test-pathway-id",
      "step-summary-pm",
      { correct: undefined },
    );
    expect(mockReviewGrade).not.toHaveBeenCalled();
  });
});

// ── mnemonic ─────────────────────────────────────────────────────────────────

describe("progressMutation — mnemonic continue", () => {
  it("calls updateProgress (correct=undefined) when Got it is clicked", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-mnemonic-pm",
        type: "mnemonic",
        title: "Mnemonic Mutation Test",
        content: "ADME",
      }),
    );

    renderPage();
    await openContentView("Mnemonic Mutation Test");

    const gotIt = await screen.findByRole("button", { name: /Got it/i });
    await userEvent.click(gotIt);

    await waitFor(() => expect(mockUpdateProgress).toHaveBeenCalledTimes(1));
    expect(mockUpdateProgress).toHaveBeenCalledWith(
      "test-pathway-id",
      "step-mnemonic-pm",
      { correct: undefined },
    );
    expect(mockReviewGrade).not.toHaveBeenCalled();
  });
});

// ── flashcard ─────────────────────────────────────────────────────────────────

describe("progressMutation — flashcard flip", () => {
  it("calls updateProgress with correct=true on first flip and enqueues SRS kind=flashcard grade=good", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-flashcard-pm",
        type: "flashcard",
        title: "Flashcard Mutation Test",
        content: "What is half-life?",
        metadata: { back: "Time for drug concentration to halve." },
      }),
    );

    renderPage();
    await openContentView("Flashcard Mutation Test");

    // Flip the card
    const flipBtn = (await screen.findAllByRole("button")).find((b) =>
      b.textContent?.includes("Tap to reveal answer"),
    )!;
    await userEvent.click(flipBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-flashcard-pm",
        { correct: true },
      ),
    );

    // SRS enqueued with flashcard kind, grade=good (correct=true on flip)
    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "flashcard",
        refId: "stone:step-flashcard-pm",
        grade: "good",
      }),
    );
  });
});

// ── quiz ─────────────────────────────────────────────────────────────────────

describe("progressMutation — quiz correct answer", () => {
  it("calls updateProgress with correct=true and enqueues SRS kind=question grade=good", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-quiz-pm",
        type: "quiz",
        title: "Quiz Mutation Test",
        question: "Which suffix do beta blockers share?",
        options: ["ACE inhibitors", "Beta blockers", "ARBs"],
        correct: 1,
      }),
    );

    renderPage();
    await openContentView("Quiz Mutation Test");

    const correctBtn = (await screen.findAllByRole("button")).find((b) =>
      b.textContent?.includes("Beta blockers"),
    )!;
    await userEvent.click(correctBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-quiz-pm",
        { correct: true },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-quiz-pm",
        grade: "good",
      }),
    );
  });
});

describe("progressMutation — quiz wrong answer", () => {
  it("calls updateProgress with correct=false and enqueues SRS kind=question grade=again", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-quiz-pm-wrong",
        type: "quiz",
        title: "Quiz Wrong Mutation Test",
        question: "Which suffix do beta blockers share?",
        options: ["ACE inhibitors", "Beta blockers", "ARBs"],
        correct: 1,
      }),
    );

    renderPage();
    await openContentView("Quiz Wrong Mutation Test");

    // Click the wrong answer (index 0 — ACE inhibitors)
    const wrongBtn = (await screen.findAllByRole("button")).find((b) =>
      b.textContent?.includes("ACE inhibitors"),
    )!;
    await userEvent.click(wrongBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-quiz-pm-wrong",
        { correct: false },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-quiz-pm-wrong",
        grade: "again",
      }),
    );
  });
});

// ── checkpoint ───────────────────────────────────────────────────────────────

describe("progressMutation — checkpoint correct answer", () => {
  it("calls updateProgress with correct=true and enqueues SRS kind=question", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-checkpoint-pm",
        type: "checkpoint",
        title: "Checkpoint Mutation Test",
        question: "Fastest onset route?",
        options: ["Oral route", "IV route", "Subcut route"],
        correct: 1,
      }),
    );

    renderPage();
    await openContentView("Checkpoint Mutation Test");

    const ivBtn = (await screen.findAllByRole("button")).find((b) =>
      b.textContent?.includes("IV route"),
    )!;
    await userEvent.click(ivBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-checkpoint-pm",
        { correct: true },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-checkpoint-pm",
        grade: "good",
      }),
    );
  });
});

// ── true_false ────────────────────────────────────────────────────────────────

describe("progressMutation — true_false correct answer", () => {
  it("calls updateProgress with correct=true and enqueues SRS kind=question grade=good", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-tf-pm",
        type: "true_false",
        title: "TF Mutation Test",
        question: "Aspirin inhibits COX.",
        options: ["True", "False"],
        correct: 0,
      }),
    );

    renderPage();
    await openContentView("TF Mutation Test");

    const trueBtn = (await screen.findAllByRole("button")).find((b) =>
      b.textContent?.trim() === "True",
    )!;
    await userEvent.click(trueBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-tf-pm",
        { correct: true },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-tf-pm",
        grade: "good",
      }),
    );
  });
});

describe("progressMutation — true_false wrong answer", () => {
  it("calls updateProgress with correct=false and enqueues SRS kind=question grade=again", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-tf-pm-wrong",
        type: "true_false",
        title: "TF Wrong Mutation Test",
        question: "Aspirin inhibits COX.",
        options: ["True", "False"],
        correct: 0, // True is correct
      }),
    );

    renderPage();
    await openContentView("TF Wrong Mutation Test");

    // Click False — the wrong answer
    const falseBtn = (await screen.findAllByRole("button")).find((b) =>
      b.textContent?.trim() === "False",
    )!;
    await userEvent.click(falseBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-tf-pm-wrong",
        { correct: false },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-tf-pm-wrong",
        grade: "again",
      }),
    );
  });
});

// ── fill_blank ────────────────────────────────────────────────────────────────

describe("progressMutation — fill_blank correct submission", () => {
  it("calls updateProgress with correct=true and enqueues SRS kind=fill_blank grade=good", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-fill-pm",
        type: "fill_blank",
        title: "Fill Blank Mutation Test",
        question: "Antidote for acetaminophen overdose is ___.",
        metadata: { answer: "acetylcysteine" },
      }),
    );

    renderPage();
    await openContentView("Fill Blank Mutation Test");

    const input = await screen.findByPlaceholderText(/Type your answer/i);
    await userEvent.type(input, "acetylcysteine");

    const submitBtn = screen.getByRole("button", { name: /^Submit$/i });
    await userEvent.click(submitBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-fill-pm",
        { correct: true },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "fill_blank",
        refId: "stone:step-fill-pm",
        grade: "good",
      }),
    );
  });
});

describe("progressMutation — fill_blank wrong submission", () => {
  it("calls updateProgress with correct=false and enqueues SRS kind=fill_blank grade=again", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-fill-pm-wrong",
        type: "fill_blank",
        title: "Fill Blank Wrong Mutation Test",
        question: "Antidote for acetaminophen overdose is ___.",
        metadata: { answer: "acetylcysteine" },
      }),
    );

    renderPage();
    await openContentView("Fill Blank Wrong Mutation Test");

    const input = await screen.findByPlaceholderText(/Type your answer/i);
    await userEvent.type(input, "totally wrong answer xyz");

    const submitBtn = screen.getByRole("button", { name: /^Submit$/i });
    await userEvent.click(submitBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-fill-pm-wrong",
        { correct: false },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "fill_blank",
        refId: "stone:step-fill-pm-wrong",
        grade: "again",
      }),
    );
  });
});

// ── drag_drop ─────────────────────────────────────────────────────────────────

describe("progressMutation — drag_drop all correct", () => {
  it("calls updateProgress with correct=true after all pairs matched correctly; no SRS", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-drag-pm",
        type: "drag_drop",
        title: "Drag Drop Mutation Test",
        question: "Match each drug to its class.",
        metadata: {
          pairs: [
            { left: "Metoprolol", right: "Beta blocker" },
            { left: "Lisinopril", right: "ACE inhibitor" },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Drag Drop Mutation Test");

    await screen.findByText("Match each drug to its class.");

    // Match Metoprolol → Beta blocker (correct)
    const metoBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Metoprolol",
    )!;
    await userEvent.click(metoBtn);
    const betaBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Beta blocker",
    )!;
    await userEvent.click(betaBtn);

    // Match Lisinopril → ACE inhibitor (correct)
    const lisBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Lisinopril",
    )!;
    await userEvent.click(lisBtn);
    const aceBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "ACE inhibitor",
    )!;
    await userEvent.click(aceBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-drag-pm",
        { correct: true },
      ),
    );

    // drag_drop does not feed SRS
    expect(mockReviewGrade).not.toHaveBeenCalled();
  });
});

describe("progressMutation — drag_drop all wrong", () => {
  it("calls updateProgress with correct=false after all pairs matched incorrectly", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-drag-pm-wrong",
        type: "drag_drop",
        title: "Drag Drop Wrong Mutation Test",
        question: "Match each drug to its class.",
        metadata: {
          pairs: [
            { left: "Metoprolol", right: "Beta blocker" },
            { left: "Lisinopril", right: "ACE inhibitor" },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Drag Drop Wrong Mutation Test");

    await screen.findByText("Match each drug to its class.");

    // Match Metoprolol → ACE inhibitor (wrong)
    const metoBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Metoprolol",
    )!;
    await userEvent.click(metoBtn);
    const aceBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "ACE inhibitor",
    )!;
    await userEvent.click(aceBtn);

    // Match Lisinopril → Beta blocker (wrong)
    const lisBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Lisinopril",
    )!;
    await userEvent.click(lisBtn);
    const betaBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.trim() === "Beta blocker",
    )!;
    await userEvent.click(betaBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-drag-pm-wrong",
        { correct: false },
      ),
    );
  });
});

// ── case_study ────────────────────────────────────────────────────────────────

describe("progressMutation — case_study all correct", () => {
  it("calls updateProgress with correct=true and enqueues SRS kind=question grade=good after all sub-questions answered correctly", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-case-pm",
        type: "case_study",
        title: "Case Study Mutation Test",
        content: "A patient presents with chest pain.",
        metadata: {
          questions: [
            {
              question: "Priority action?",
              options: ["Check BP", "Obtain ECG", "Give aspirin"],
              correct: 1,
            },
            {
              question: "Next medication?",
              options: ["Morphine", "Nitroglycerin", "Aspirin"],
              correct: 2,
            },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Case Study Mutation Test");

    await screen.findByText("Priority action?");

    // Answer first sub-question correctly (Obtain ECG, index 1)
    const ecgBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Obtain ECG"),
    )!;
    await userEvent.click(ecgBtn);

    // Wait for second sub-question after 800 ms delay
    await waitFor(
      () => expect(screen.getByText("Next medication?")).toBeInTheDocument(),
      { timeout: 2000 },
    );

    // Answer second sub-question correctly (Aspirin, index 2)
    const aspirinBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Aspirin"),
    )!;
    await userEvent.click(aspirinBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-case-pm",
        { correct: true },
      ),
    );

    // case_study now feeds SRS using its first sub-question as the prompt
    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-case-pm",
        grade: "good",
      }),
    );
  });
});

describe("progressMutation — case_study majority wrong", () => {
  it("calls updateProgress with correct=false when fewer than half are answered correctly", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-case-pm-wrong",
        type: "case_study",
        title: "Case Study Wrong Mutation Test",
        content: "A patient presents with chest pain.",
        metadata: {
          questions: [
            {
              question: "Priority action?",
              options: ["Check BP", "Obtain ECG", "Give aspirin"],
              correct: 1,
            },
            {
              question: "Next medication?",
              options: ["Morphine", "Nitroglycerin", "Aspirin"],
              correct: 2,
            },
          ],
        },
      }),
    );

    renderPage();
    await openContentView("Case Study Wrong Mutation Test");

    await screen.findByText("Priority action?");

    // Answer first sub-question wrong (Check BP, index 0)
    const checkBpBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Check BP"),
    )!;
    await userEvent.click(checkBpBtn);

    // Wait for second sub-question
    await waitFor(
      () => expect(screen.getByText("Next medication?")).toBeInTheDocument(),
      { timeout: 2000 },
    );

    // Answer second sub-question wrong (Morphine, index 0)
    const morphineBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Morphine"),
    )!;
    await userEvent.click(morphineBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-case-pm-wrong",
        { correct: false },
      ),
    );
  });
});

// ── challenge ─────────────────────────────────────────────────────────────────

describe("progressMutation — challenge correct answer", () => {
  it("calls updateProgress with correct=true and enqueues SRS kind=question grade=good", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-challenge-pm",
        type: "challenge",
        title: "Challenge Mutation Test",
        question: "Antidote for heparin overdose?",
        options: ["Vitamin K", "Protamine sulfate", "Fresh frozen plasma"],
        correct: 1,
        metadata: { timeLimit: 120 }, // long enough to not expire during the test
      }),
    );

    renderPage();
    await openContentView("Challenge Mutation Test");

    await screen.findByText("Antidote for heparin overdose?");

    const correctBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Protamine sulfate"),
    )!;
    await userEvent.click(correctBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-challenge-pm",
        { correct: true },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-challenge-pm",
        grade: "good",
      }),
    );
  });
});

describe("progressMutation — challenge wrong answer", () => {
  it("calls updateProgress with correct=false and enqueues SRS kind=question grade=again", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-challenge-pm-wrong",
        type: "challenge",
        title: "Challenge Wrong Mutation Test",
        question: "Antidote for heparin overdose?",
        options: ["Vitamin K", "Protamine sulfate", "Fresh frozen plasma"],
        correct: 1,
        metadata: { timeLimit: 120 },
      }),
    );

    renderPage();
    await openContentView("Challenge Wrong Mutation Test");

    await screen.findByText("Antidote for heparin overdose?");

    // Click the wrong answer (Vitamin K, index 0)
    const wrongBtn = screen.getAllByRole("button").find((b) =>
      b.textContent?.includes("Vitamin K"),
    )!;
    await userEvent.click(wrongBtn);

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-challenge-pm-wrong",
        { correct: false },
      ),
    );

    expect(mockReviewGrade).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "question",
        refId: "stone:step-challenge-pm-wrong",
        grade: "again",
      }),
    );
  });
});

// ── med_math ──────────────────────────────────────────────────────────────────

describe("progressMutation — med_math correct grade", () => {
  it("calls gradePathwayStep then updateProgress with server-provided correct=true", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-medmath-pm",
        type: "med_math",
        title: "Med Math Mutation Test",
        metadata: {
          stem: "Patient requires 500 mL of NS over 4 hours.",
          question: "What is the IV rate in mL/hr?",
          answerType: "numeric",
          unit: "mL/hr",
          answer: 125,
          steps: [],
        },
      }),
    );
    mockGradePathwayStep.mockResolvedValue({
      correct: true,
      correctAnswer: 125,
      unit: "mL/hr",
      steps: [],
    });

    renderPage();
    await openContentView("Med Math Mutation Test");

    // Trigger the onSubmit callback exposed by the ProblemCard mock
    const submitBtn = await screen.findByTestId("med-math-submit");
    await userEvent.click(submitBtn);

    // gradePathwayStep should be called first with the pathway and step ids
    await waitFor(() =>
      expect(mockGradePathwayStep).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-medmath-pm",
        "test-answer",
      ),
    );

    // updateProgress receives the server-determined correctness
    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-medmath-pm",
        { correct: true },
      ),
    );

    // med_math does not feed the SRS queue
    expect(mockReviewGrade).not.toHaveBeenCalled();
  });
});

describe("progressMutation — med_math wrong grade", () => {
  it("calls gradePathwayStep then updateProgress with server-provided correct=false", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-medmath-pm-wrong",
        type: "med_math",
        title: "Med Math Wrong Mutation Test",
        metadata: {
          stem: "Patient requires 500 mL of NS over 4 hours.",
          question: "What is the IV rate in mL/hr?",
          answerType: "numeric",
          unit: "mL/hr",
          answer: 125,
          steps: [],
        },
      }),
    );
    mockGradePathwayStep.mockResolvedValue({
      correct: false,
      correctAnswer: 125,
      unit: "mL/hr",
      steps: [],
    });

    renderPage();
    await openContentView("Med Math Wrong Mutation Test");

    const submitBtn = await screen.findByTestId("med-math-submit");
    await userEvent.click(submitBtn);

    await waitFor(() =>
      expect(mockGradePathwayStep).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-medmath-pm-wrong",
        "test-answer",
      ),
    );

    await waitFor(() =>
      expect(mockUpdateProgress).toHaveBeenCalledWith(
        "test-pathway-id",
        "step-medmath-pm-wrong",
        { correct: false },
      ),
    );
  });
});

describe("progressMutation — med_math grading failure", () => {
  it("does NOT call updateProgress when gradePathwayStep rejects", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-medmath-pm-err",
        type: "med_math",
        title: "Med Math Error Mutation Test",
        metadata: {
          stem: "Patient requires 500 mL of NS over 4 hours.",
          question: "What is the IV rate in mL/hr?",
          answerType: "numeric",
          unit: "mL/hr",
          answer: 125,
          steps: [],
        },
      }),
    );
    mockGradePathwayStep.mockRejectedValue(new Error("Network error"));

    renderPage();
    await openContentView("Med Math Error Mutation Test");

    const submitBtn = await screen.findByTestId("med-math-submit");
    await userEvent.click(submitBtn);

    // Wait for gradePathwayStep to have been called and rejected
    await waitFor(() => expect(mockGradePathwayStep).toHaveBeenCalled());

    // updateProgress must NOT be called when grading fails
    expect(mockUpdateProgress).not.toHaveBeenCalled();
  });
});

// =============================================================================
// med_math
// =============================================================================

// ─────────────────────────────────────────────────────────────────────────────
// med_math
// ─────────────────────────────────────────────────────────────────────────────

describe("med_math step", () => {
  it("renders the ProblemCard with the stem from step metadata", async () => {
    mockGetPathway.mockResolvedValue(
      makePathway({
        id: "step-medmath",
        type: "med_math",
        title: "IV Rate Calculation",
        metadata: {
          stem: "Patient requires 500 mL of NS over 4 hours.",
          question: "What is the IV rate in mL/hr?",
          answerType: "numeric",
          unit: "mL/hr",
          answer: 125,
          steps: [],
        },
      }),
    );

    renderPage();
    await openContentView("IV Rate Calculation");

    // The mocked ProblemCard renders its stem prop in a testid element
    const card = await screen.findByTestId("problem-card");
    expect(card).toHaveTextContent("Patient requires 500 mL of NS over 4 hours.");
  });
});

// =============================================================================
// Step-less pathway
// =============================================================================

describe("pathway with no resolvable steps", () => {
  it("shows a clear empty state instead of an indefinite loading spinner", async () => {
    mockGetPathway.mockResolvedValue({
      id: "test-pathway-id",
      title: "Empty Pathway",
      description: "A pathway with no steps",
      status: "draft",
      userId: "user-1",
      modules: [],
    });

    renderPage();

    expect(await screen.findByText(/no steps yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/loading pathway/i)).not.toBeInTheDocument();
  });
});

// =============================================================================
// Completion certificate gating
// =============================================================================

describe("completion certificate", () => {
  it("does not trigger when a module has not been scored yet, even if the scored ones passed", async () => {
    mockGetPathway.mockResolvedValue({
      id: "test-pathway-id",
      title: "Two Module Pathway",
      description: "A pathway with two modules",
      status: "draft",
      userId: "user-1",
      modules: [
        { id: "mod-1", title: "Module 1", minQuizScore: 70, steps: [{ ...DUMMY_STEP, id: "m1-step", title: "Module 1 Step" }] },
        { id: "mod-2", title: "Module 2", minQuizScore: 70, steps: [{ ...DUMMY_STEP, id: "m2-step", title: "Module 2 Step" }] },
      ],
    });
    mockGetProgress.mockResolvedValue({
      completedSteps: ["m1-step"],
      moduleScores: { "mod-1": { correct: 5, total: 5, passed: true } },
      unlockedModules: ["mod-1", "mod-2"],
    });

    renderPage();
    await screen.findByTitle("Module 1 Step");

    expect(localStorage.getItem("cert_shown_test-pathway-id")).toBeNull();
  });

  it("triggers once every module in the pathway has a passing score", async () => {
    mockGetPathway.mockResolvedValue({
      id: "test-pathway-id",
      title: "Two Module Pathway",
      description: "A pathway with two modules",
      status: "draft",
      userId: "user-1",
      modules: [
        { id: "mod-1", title: "Module 1", minQuizScore: 70, steps: [{ ...DUMMY_STEP, id: "m1-step", title: "Module 1 Step" }] },
        { id: "mod-2", title: "Module 2", minQuizScore: 70, steps: [{ ...DUMMY_STEP, id: "m2-step", title: "Module 2 Step" }] },
      ],
    });
    mockGetProgress.mockResolvedValue({
      completedSteps: ["m1-step", "m2-step"],
      moduleScores: {
        "mod-1": { correct: 5, total: 5, passed: true },
        "mod-2": { correct: 4, total: 5, passed: true },
      },
      unlockedModules: ["mod-1", "mod-2"],
    });

    renderPage();
    await screen.findByTitle("Module 1 Step");

    await waitFor(() =>
      expect(localStorage.getItem("cert_shown_test-pathway-id")).toBe("1"),
    );
  });
});
