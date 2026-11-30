import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { MaiaBlock } from "@workspace/api-zod/maia";
import { useState } from "react";
import MaiaMessageRenderer from "./MaiaMessageRenderer";
import { MaiaProvider, type MaiaLearningState } from "../../contexts/MaiaContext";
import MaiaFloatingWindow from "./MaiaFloatingWindow";
import MaiaPage from "../../pages/MaiaPage";

vi.mock("@clerk/react", () => ({
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue(null) }),
}));

const source = {
  id: "source-1",
  label: "cardiac-notes.pdf",
  pageStart: 4,
  pageEnd: 5,
  section: "Preload",
  excerpt: "Preload is the ventricular volume before contraction.",
};

const quiz: MaiaBlock = {
  version: 1,
  id: "quiz-1",
  state: "ready",
  kind: "quiz",
  prompt: "What does preload describe?",
  options: [
    { id: "a", label: "Ventricular volume before contraction" },
    { id: "b", label: "Resistance after contraction" },
  ],
  correctOptionId: "a",
  rationale: "Preload is the volume stretching the ventricle at end diastole.",
  sourceRefs: [source],
};

function StatefulRenderer({
  blocks,
  onFollowUp = vi.fn(),
}: {
  blocks: MaiaBlock[];
  onFollowUp?: (text: string) => void;
}) {
  const [state, setState] = useState<Record<string, MaiaLearningState>>({});
  return (
    <MaiaMessageRenderer
      blocks={blocks}
      learningState={state}
      onLearningStateChange={(id, update) => setState(prev => ({ ...prev, [id]: { ...prev[id], ...update } }))}
      onFollowUp={onFollowUp}
    />
  );
}

describe("MaiaMessageRenderer", () => {
  beforeEach(() => {
    localStorage.removeItem("bsa_maia_messages");
  });

  it("renders safe markdown structure, tables, and citations", async () => {
    const user = userEvent.setup();
    render(
      <MaiaMessageRenderer
        content={"# Cardiac preload\n\n**Preload** is important.\n\n- Volume\n- Stretch\n\n```js\nconst safe = '<script>';\n```\n\n| Drug | Use |\n| --- | --- |\n| Digoxin | Heart failure |"}
        citations={[source]}
      />,
    );

    expect(screen.getByRole("heading", { name: "Cardiac preload" })).toBeInTheDocument();
    expect(screen.getByText("Preload", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getByText(/const safe/)).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cardiac-notes\.pdf/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /cardiac-notes\.pdf/i }));
    expect(screen.getByText("Section:")).toBeInTheDocument();
    expect(screen.getByText(/Preload is the ventricular volume/)).toBeInTheDocument();
  });

  it("supports quiz answer, rationale, retry, and follow-up", async () => {
    const user = userEvent.setup();
    const onFollowUp = vi.fn();
    render(<StatefulRenderer blocks={[quiz]} onFollowUp={onFollowUp} />);

    await user.click(screen.getByRole("button", { name: /ventricular volume before contraction/i }));
    await user.click(screen.getByRole("button", { name: /check answer/i }));
    expect(screen.getByText("Correct.")).toBeInTheDocument();
    expect(screen.getByText(/Preload is the volume stretching/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /ask maia about it/i }));
    expect(onFollowUp).toHaveBeenCalledWith(expect.stringContaining("What does preload describe?"));

    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(screen.getByRole("button", { name: /check answer/i })).toBeDisabled();
  });

  it("supports flashcard reveal and completion state", async () => {
    const user = userEvent.setup();
    const flashcard: MaiaBlock = {
      version: 1,
      id: "card-1",
      state: "ready",
      kind: "flashcard",
      front: "What is afterload?",
      back: "The resistance the ventricle must overcome.",
      sourceRefs: [],
    };
    render(<StatefulRenderer blocks={[flashcard]} />);

    await user.click(screen.getByRole("button", { name: /reveal answer/i }));
    expect(screen.getByText(/resistance the ventricle/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /mark complete/i }));
    expect(screen.getByText("Completed")).toBeInTheDocument();
  });

  it("renders study plans as interactive checklists and recommends the next step", async () => {
    const user = userEvent.setup();
    const plan: MaiaBlock = {
      version: 1,
      id: "plan-1",
      state: "ready",
      kind: "study_plan",
      title: "Heart failure review",
      steps: [
        { id: "step-1", title: "Review preload", description: "Read the short explanation.", minutes: 10 },
        { id: "step-2", title: "Practice questions", description: "Answer two questions.", minutes: 15 },
      ],
      sourceRefs: [],
    };
    const onFollowUp = vi.fn();
    render(<StatefulRenderer blocks={[plan]} onFollowUp={onFollowUp} />);

    expect(screen.getByText("2 steps · about 25 minutes")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /mark complete: review preload/i }));
    expect(screen.getByText("Start next step")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /start next step/i }));
    expect(onFollowUp).toHaveBeenCalledWith(expect.stringContaining("Practice questions"));
  });

  it("renders diagrams with a text alternative and falls back for malformed blocks", () => {
    const diagram: MaiaBlock = {
      version: 1,
      id: "diagram-1",
      state: "ready",
      kind: "diagram",
      diagramType: "flowchart",
      layout: "flow",
      title: "Clinical reasoning",
      altText: "A flowchart showing clinical reasoning from assessment to action.",
      nodes: [
        { id: "assess", label: "Assess", detail: "Collect findings." },
        { id: "act", label: "Act" },
      ],
      edges: [{ from: "assess", to: "act", label: "then" }],
      sourceRefs: [],
    };
    render(<MaiaMessageRenderer blocks={[diagram, { kind: "quiz", id: "broken" }]} />);

    expect(screen.getByRole("region", { name: /diagram: clinical reasoning/i })).toBeInTheDocument();
    expect(screen.getAllByText("Act").length).toBeGreaterThan(0);
    expect(screen.getByText(/learning resource unavailable/i)).toBeInTheDocument();
  });

  it("renders AI attribution, expands illustrations, and offers retry on failure", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const illustration: MaiaBlock = {
      version: 1,
      id: "illustration-1",
      state: "ready",
      kind: "illustration",
      status: "ready",
      prompt: "Show preload",
      altText: "A labeled educational illustration of preload.",
      attributionLabel: "AI-generated illustration",
      imageDataUrl: "data:image/png;base64,aGVsbG8=",
      retryable: true,
      sourceRefs: [source],
    };
    render(<MaiaMessageRenderer blocks={[illustration]} onIllustrationRetry={onRetry} />);

    expect(screen.getByText("AI-generated illustration")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /expand illustration/i }));
    expect(screen.getByRole("dialog", { name: /expanded illustration/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close expanded illustration/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const failed: MaiaBlock = {
      ...illustration,
      id: "illustration-failed",
      status: "error",
      imageDataUrl: undefined,
      errorMessage: "The provider timed out.",
      retryable: true,
    };
    render(<MaiaMessageRenderer blocks={[failed]} onIllustrationRetry={onRetry} />);
    expect(screen.getByText("The provider timed out.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry illustration/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders a loading illustration with an accessible cancellation action", () => {
    const loading: MaiaBlock = {
      version: 1,
      id: "illustration-loading",
      state: "ready",
      kind: "illustration",
      status: "loading",
      prompt: "Show preload",
      altText: "Generating an educational illustration of preload.",
      attributionLabel: "AI-generated illustration",
      retryable: false,
      sourceRefs: [],
    };
    render(<MaiaMessageRenderer blocks={[loading]} onIllustrationCancel={vi.fn()} />);
    expect(screen.getByTestId("illustration-illustration-loading")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/creating a bounded educational illustration/i);
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
  });

  it("keeps quiz state when expanding from the floating window to /maia", async () => {
    const stored = [{
      role: "assistant",
      content: "",
      studyMode: false,
      blocks: [quiz],
      citations: [],
    }];
    localStorage.setItem("bsa_maia_messages", JSON.stringify(stored));
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/nclex"]}>
        <MaiaProvider>
          <MaiaFloatingWindow />
          <Routes>
            <Route path="/nclex" element={<div>nclex page</div>} />
            <Route path="/maia" element={<MaiaPage />} />
          </Routes>
        </MaiaProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: /open maia ai tutor/i }));
    await user.click(screen.getByRole("button", { name: /ventricular volume before contraction/i }));
    await user.click(screen.getByRole("button", { name: /check answer/i }));
    expect(screen.getByText("Correct.")).toBeInTheDocument();

    await user.click(screen.getByTitle(/open full maia page/i));
    await waitFor(() => expect(screen.getByText(/maia can make mistakes/i)).toBeInTheDocument());
    expect(screen.getByText("Correct.")).toBeInTheDocument();
    expect(screen.getByText(/Preload is the volume stretching/)).toBeInTheDocument();
  });
});