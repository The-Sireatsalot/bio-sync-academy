import { describe, expect, it } from "vitest";
import {
  buildStudyCoach,
  classifyStudyGoal,
  studyCoachPrompt,
} from "../lib/studyCoach";

describe("proactive study coach", () => {
  const now = new Date("2026-09-08T12:00:00.000Z");

  it("classifies a deadline-aware exam goal and parses its time budget", () => {
    const goal = classifyStudyGoal("Help me prepare for my exam on Wednesday. I have 90 minutes.", now);
    expect(goal).toMatchObject({
      intent: "exam_preparation",
      examDate: "2026-09-09",
      availableMinutes: 90,
    });
  });

  it("keeps narrow teaching, review, and resource requests distinct", () => {
    expect(classifyStudyGoal("Explain preload simply", now).intent).toBe("teach_concept");
    expect(classifyStudyGoal("Review my cardiac notes", now).intent).toBe("review");
    expect(classifyStudyGoal("Make flashcards for beta blockers", now)).toMatchObject({
      intent: "resource_request",
      resourceKind: "flashcard",
    });
    expect(classifyStudyGoal("Quiz me on insulin safety", now).intent).toBe("practice");
    expect(classifyStudyGoal("What is the SBAR technique?", now).intent).toBe("direct_question");
  });

  it("builds a bounded exam sequence grounded in the selected library", () => {
    const coach = buildStudyCoach({
      message: "Prepare me for the pharmacology exam on Friday",
      now,
      readySourceCount: 4,
      sourceLabels: ["Pharmacology lecture.pdf", "Course syllabus.pdf"],
      excludedFileIds: ["excluded-file"],
    });

    expect(coach.intent).toBe("exam_preparation");
    expect(coach.steps).toHaveLength(4);
    expect(coach.steps[0].status).toBe("current");
    expect(coach.readySourceCount).toBe(4);
    expect(coach.excludedFileIds).toEqual(["excluded-file"]);
    expect(coach.nextAction?.kind).toBe("accept_activity");
    expect(studyCoachPrompt(coach)).toContain("Use only the retrieved course-library evidence");
  });

  it("preserves progress when a student asks for the next activity", () => {
    const coach = buildStudyCoach({
      message: "Continue with the next activity",
      readySourceCount: 2,
      previous: {
        objective: "Prepare for my exam",
        intent: "exam_preparation",
        completedStepIds: ["map-priorities"],
      },
    });

    expect(coach.objective).toBe("Prepare for my exam");
    expect(coach.steps.find((step) => step.id === "map-priorities")?.status).toBe("complete");
    expect(coach.currentStepId).toBe("learn-high-yield");
  });

  it("does not silently leave course mode when the library is empty", () => {
    const coach = buildStudyCoach({
      message: "What is shock?",
      readySourceCount: 0,
      sourceMode: "course",
    });

    expect(coach.sourceMode).toBe("course");
    expect(coach.actions.some((action) => action.kind === "general_knowledge" && action.sourceMode === "general")).toBe(true);
    expect(coach.actions.some((action) => action.kind === "online_research" && action.sourceMode === "online")).toBe(true);
    expect(studyCoachPrompt(coach)).toContain("not answer the request");
  });

  it("marks supplemental answers separately from course mode", () => {
    const coach = buildStudyCoach({
      message: "Answer this using general nursing knowledge",
      readySourceCount: 3,
      sourceMode: "general",
    });
    expect(coach.sourceMode).toBe("general");
    expect(studyCoachPrompt(coach)).toContain("Supplemental nursing knowledge");
  });
});