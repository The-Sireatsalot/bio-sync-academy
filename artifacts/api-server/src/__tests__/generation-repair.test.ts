import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreate } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
}));

vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: { chat: { completions: { create: mockCreate } } },
}));

import { buildMAIAPathway } from "../routes/generation";

const SOURCE = "Beta blockers reduce heart rate and blood pressure in patients with hypertension.";
const FALLBACK_SOURCE = [
  "Metoprolol lowers heart rate.",
  "Furosemide increases urine output.",
  "Amlodipine relaxes vascular smooth muscle.",
  "Lisinopril lowers blood pressure.",
].join(" ");

const invalidCandidate = {
  question: "Beta blockers",
  options: ["one", "two"],
  correct: 4,
  explanation: "Too short.",
};

const repairedCandidate = {
  title: "Clinical Check",
  question: "A nurse is preparing to administer a beta blocker. Which finding should the nurse expect based on the source material?",
  options: [
    "Beta blockers reduce heart rate and blood pressure.",
    "An increased urine output from diuresis.",
    "A relaxed vascular smooth muscle response from a calcium channel blocker.",
    "An elevated heart rate caused by the medication.",
  ],
  correct: 0,
  explanation: "The source states beta blockers reduce heart rate and blood pressure. This directly supports the correct option. The other options refer to different source facts.",
  sourceAnchors: ["Beta blockers", "heart rate"],
};

function completion(body: unknown) {
  return { choices: [{ message: { content: JSON.stringify(body) } }] };
}

describe("pathway quiz repair", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("repairs malformed candidates once and keeps only the locally valid result", async () => {
    mockCreate.mockImplementation(async (request: { messages: Array<{ content: string }> }) => {
      const system = request.messages[0].content;
      if (system.startsWith("Repair only")) return completion({ quizzes: [repairedCandidate] });
      if (system.includes("Key Takeaways")) return completion({ takeaways: [] });
      return completion({
        title: "Beta Blockers",
        content: "Beta blockers reduce heart rate and blood pressure. Nurses monitor patients for the expected hemodynamic response and use the source material to guide safe care decisions.",
        quizzes: [invalidCandidate],
      });
    });

    const pathway = await buildMAIAPathway("repair-success", SOURCE, "Cardiac Review", "notes", () => {});
    const quizzes = pathway.modules.flatMap(module => module.steps.filter(step => step.type === "quiz"));
    const repairCalls = mockCreate.mock.calls.filter(([request]) =>
      request.messages[0].content.startsWith("Repair only"),
    );

    expect(repairCalls).toHaveLength(1);
    expect(quizzes).toHaveLength(1);
    expect(quizzes[0].question).toBe(repairedCandidate.question);
    expect(quizzes[0]).not.toHaveProperty("sourceAnchors");
    expect(quizzes[0]).not.toHaveProperty("conceptKeys");
  });

  it("omits a failed repair without issuing another repair request", async () => {
    mockCreate.mockImplementation(async (request: { messages: Array<{ content: string }> }) => {
      const system = request.messages[0].content;
      if (system.startsWith("Repair only")) return completion({ quizzes: [invalidCandidate] });
      if (system.includes("Key Takeaways")) return completion({ takeaways: [] });
      return completion({
        title: "Beta Blockers",
        content: "Beta blockers reduce heart rate and blood pressure. Nurses monitor patients for the expected hemodynamic response and use the source material to guide safe care decisions.",
        quizzes: [invalidCandidate],
      });
    });

    const pathway = await buildMAIAPathway("repair-failure", SOURCE, "Cardiac Review", "notes", () => {});
    const quizzes = pathway.modules.flatMap(module => module.steps.filter(step => step.type === "quiz"));
    const repairCalls = mockCreate.mock.calls.filter(([request]) =>
      request.messages[0].content.startsWith("Repair only"),
    );

    expect(repairCalls).toHaveLength(1);
    expect(quizzes).toHaveLength(0);
  });

  it("uses source-backed quizzes when AI calls fail or candidates remain invalid", async () => {
    mockCreate.mockRejectedValueOnce(new Error("AI unavailable"));
    const unavailablePathway = await buildMAIAPathway(
      "fallback-unavailable",
      FALLBACK_SOURCE,
      "Medication Effects",
      "notes",
      () => {},
    );
    expect(unavailablePathway.modules.flatMap(module => module.steps.filter(step => step.type === "quiz"))).not.toHaveLength(0);

    mockCreate.mockReset();
    mockCreate.mockImplementation(async (request: { messages: Array<{ content: string }> }) => {
      const system = request.messages[0].content;
      if (system.startsWith("Repair only")) return completion({ quizzes: [invalidCandidate] });
      if (system.includes("Key Takeaways")) return completion({ takeaways: [] });
      return completion({
        title: "Medication Effects",
        content: "Medication effects are reviewed from the uploaded notes.",
        quizzes: [invalidCandidate],
      });
    });
    const rejectedPathway = await buildMAIAPathway(
      "fallback-rejected",
      FALLBACK_SOURCE,
      "Medication Effects",
      "notes",
      () => {},
    );
    expect(rejectedPathway.modules.flatMap(module => module.steps.filter(step => step.type === "quiz"))).not.toHaveLength(0);
  });

  it("enforces the global repair cap across generation units", async () => {
    mockCreate.mockImplementation(async (request: { messages: Array<{ content: string }> }) => {
      const system = request.messages[0].content;
      if (system.startsWith("Repair only")) return completion({ quizzes: [invalidCandidate] });
      if (system.includes("Key Takeaways")) return completion({ takeaways: [] });
      return completion({
        title: "Medication Review",
        content: "Beta blockers reduce heart rate and blood pressure. Nurses monitor patients for the expected hemodynamic response and use the source material to guide safe care decisions.",
        quizzes: [invalidCandidate],
      });
    });

    const largeSource = Array.from(
      { length: 10 },
      () => `${SOURCE} `.repeat(100),
    ).join("\n");
    await buildMAIAPathway("repair-cap", largeSource, "Cardiac Review", "notes", () => {});
    const repairCalls = mockCreate.mock.calls.filter(([request]) =>
      request.messages[0].content.startsWith("Repair only"),
    );

    expect(repairCalls).toHaveLength(10);
  });
});