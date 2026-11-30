import type {
  MaiaCoach,
  MaiaCoachAction,
  MaiaCoachStep,
  MaiaCoachStep,
  MaiaSourceMode,
  MaiaStudyIntent,
} from "@workspace/api-zod/maia";

export type StudyGoal = {
  objective: string;
  intent: MaiaStudyIntent;
  examDate: string | null;
  availableMinutes: number | null;
  resourceKind: "quiz" | "flashcard" | "table" | "diagram" | null;
};

export type CoachStateInput = {
  objective?: string;
  intent?: MaiaStudyIntent;
  examDate?: string | null;
  availableMinutes?: number | null;
  completedStepIds?: string[];
};

export type StudyCoachInput = {
  message: string;
  now?: Date;
  sourceMode?: MaiaSourceMode;
  readySourceCount: number;
  excludedFileIds?: string[];
  sourceLabels?: string[];
  topicLabels?: string[];
  previous?: CoachStateInput;
};

const WEEKDAYS = new Map([
  ["sunday", 0], ["monday", 1], ["tuesday", 2], ["wednesday", 3],
  ["thursday", 4], ["friday", 5], ["saturday", 6],
]);

function cleanMessage(message: string): string {
  return message.trim().replace(/\s+/g, " ").slice(0, 1_000);
}

function nextWeekday(day: number, now: Date): string {
  const result = new Date(now);
  const delta = (day - now.getDay() + 7) % 7 || 7;
  result.setDate(now.getDate() + delta);
  return result.toISOString().slice(0, 10);
}

function parseDate(message: string, now: Date): string | null {
  const iso = message.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];

  const month = message.match(
    /\b(?:by|on|for|this|next)?\s*(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:,?\s*(20\d{2}))?\b/i,
  );
  if (month) {
    const parsed = new Date(`${month[1]} ${month[2]}, ${month[3] ?? now.getFullYear()}`);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }

  const weekday = message.match(
    /\b(?:by|on|this|next)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
  );
  if (weekday) return nextWeekday(WEEKDAYS.get(weekday[1].toLowerCase())!, now);
  return null;
}

function parseAvailableMinutes(message: string): number | null {
  const duration = message.match(/\b(?:in|within|only|have|for)?\s*(\d+)\s*(minutes?|mins?|hours?|hrs?|days?)\b/i);
  if (!duration) return null;
  const amount = Number(duration[1]);
  const unit = duration[2].toLowerCase();
  if (unit.startsWith("day")) return Math.min(amount * 24 * 60, 100_000);
  if (unit.startsWith("hour") || unit.startsWith("hr")) return Math.min(amount * 60, 100_000);
  return Math.min(amount, 100_000);
}

export function classifyStudyGoal(message: string, now = new Date()): StudyGoal {
  const normalized = cleanMessage(message).toLowerCase();
  const resourceKind = /\bquiz|test me|practice questions?\b/.test(normalized)
    ? "quiz"
    : /\bflashcards?\b/.test(normalized)
      ? "flashcard"
      : /\btable|compare|comparison\b/.test(normalized)
        ? "table"
        : /\bdiagram|map|visuali[sz]e\b/.test(normalized)
          ? "diagram"
          : null;
  const examDate = parseDate(normalized, now);
  const availableMinutes = parseAvailableMinutes(normalized);
  const intent: MaiaStudyIntent =
    (/\b(exam|test|midterm|final|nclex)\b/.test(normalized)
      && /\b(prepare|preparing|study|ready|pass|review|by|on|for)\b/.test(normalized))
      || Boolean(examDate && /\b(study|prepare|exam|test|review)\b/.test(normalized))
      ? "exam_preparation"
      : resourceKind
        ? resourceKind === "quiz" ? "practice" : "resource_request"
        : /\b(review|recap|refresh|go over|revise)\b/.test(normalized)
          ? "review"
          : /\b(teach|explain|understand|walk me through|how does)\b/.test(normalized)
            ? "teach_concept"
            : "direct_question";

  return {
    objective: cleanMessage(message),
    intent,
    examDate,
    availableMinutes,
    resourceKind,
  };
}

function step(
  id: string,
  title: string,
  description: string,
  minutes: number,
): MaiaCoachStep {
  return { id, title, description, minutes, status: "upcoming" };
}

function actionsFor(sourceMode: MaiaSourceMode, objective: string, hasEvidence: boolean): MaiaCoachAction[] {
  const actions: MaiaCoachAction[] = [
    {
      kind: "accept_activity",
      label: "Start the next activity",
      prompt: "Continue with the recommended next activity in my current study plan.",
      sourceMode,
    },
    {
      kind: "different_resource",
      label: "Use a different resource",
      prompt: "Use a different resource from my current study plan and explain why it helps.",
      sourceMode,
    },
    {
      kind: "direct_answer",
      label: "Answer me directly",
      prompt: `Answer my original request directly without changing my current study plan: ${objective}`,
      sourceMode,
    },
  ];
  if (!hasEvidence || sourceMode === "course") {
    actions.push({
      kind: "general_knowledge",
      label: "Use general nursing knowledge",
      prompt: "Give me a supplemental answer from general nursing knowledge. Clearly label anything not found in my course library.",
      sourceMode: "general",
    });
    actions.push({
      kind: "online_research",
      label: "Research online",
      prompt: "Search online for this question and cite the results.",
      sourceMode: "online",
    });
  }
  return actions.slice(0, 6);
}

export function buildStudyCoach(input: StudyCoachInput): MaiaCoach {
  const goal = classifyStudyGoal(input.message, input.now);
  const previous = input.previous;
  const objective = previous?.objective && goal.intent === "direct_question"
    ? previous.objective
    : goal.objective;
  const intent = previous?.objective && goal.intent === "direct_question"
    ? previous.intent ?? goal.intent
    : goal.intent;
  const examDate = goal.examDate ?? previous?.examDate ?? null;
  const availableMinutes = goal.availableMinutes ?? previous?.availableMinutes ?? null;
  const sourceMode = input.sourceMode ?? "course";
  const sourceLabels = Array.from(new Set(input.sourceLabels ?? [])).slice(0, 8);
  const topicLabels = Array.from(new Set(input.topicLabels ?? [])).filter(Boolean).slice(0, 8);
  const sourceSummary = topicLabels.length > 0
    ? `Prioritize these retrieved topics: ${topicLabels.join(", ")}.`
    : sourceLabels.length > 0
      ? `Grounded in ${sourceLabels.join(", ")}.`
    : "Use the complete ready course library.";
  const hasEvidence = input.readySourceCount > 0 && sourceMode === "course";

  let steps: MaiaCoachStep[];
  if (intent === "exam_preparation") {
    const budget = availableMinutes ? Math.max(10, Math.floor(availableMinutes / 4)) : 25;
    steps = [
      step("map-priorities", "Map the exam priorities", `${sourceSummary} Identify the highest-yield objectives and gaps before studying.`, Math.min(budget, 45)),
      step("learn-high-yield", "Learn the highest-yield concepts", "Work through the most important concepts with concise explanations and clinical connections.", Math.min(budget, 60)),
      step("practice-retrieval", "Practice active recall", "Complete a short quiz or explain-back activity, then use mistakes to target review.", Math.min(budget, 45)),
      step("final-review", "Review weak spots", "Revisit missed concepts and finish with a compact exam-day checklist.", Math.min(budget, 30)),
    ];
  } else if (intent === "practice" || intent === "resource_request") {
    steps = [
      step("start-resource", "Complete the requested practice", "Use the requested resource type, grounded in the selected course materials.", 15),
      step("check-reasoning", "Check the reasoning", "Review the explanation and connect each answer to the source material.", 10),
      step("target-gaps", "Target the gaps", "Choose one missed or uncertain concept for a focused follow-up.", 10),
    ];
  } else if (intent === "review") {
    steps = [
      step("refresh-concepts", "Refresh the key concepts", "Review the most relevant material from the ready course library.", 15),
      step("retrieve-and-check", "Retrieve without notes", "Answer a few recall prompts and correct misunderstandings.", 15),
      step("close-gaps", "Close one remaining gap", "Choose the next concept to teach or practice based on your responses.", 10),
    ];
  } else {
    steps = [
      step("answer-question", "Answer the question", "Teach the concept clearly and connect it to the available course evidence.", 10),
      step("reinforce", "Reinforce the learning", "Use a short example, recall prompt, or resource to make the idea stick.", 10),
    ];
  }

  const completed = new Set((previous?.completedStepIds ?? []).filter((id) => steps.some((candidate) => candidate.id === id)));
  const current = steps.find((candidate) => !completed.has(candidate.id)) ?? null;
  steps = steps.map((candidate) => ({
    ...candidate,
    status: completed.has(candidate.id) ? "complete" : candidate.id === current?.id ? "current" : "upcoming",
  }));
  const actions = actionsFor(sourceMode, objective, hasEvidence);
  const nextAction = current
    ? actions.find((action) => action.kind === "accept_activity") ?? null
    : actions.find((action) => action.kind === "direct_answer") ?? null;

  return {
    objective,
    intent,
    examDate,
    availableMinutes,
    sourceMode,
    readySourceCount: Math.min(Math.max(0, input.readySourceCount), 100),
    excludedFileIds: Array.from(new Set(input.excludedFileIds ?? [])).slice(0, 100),
    currentStepId: current?.id ?? null,
    completedStepIds: Array.from(completed),
    steps,
    nextAction,
    actions,
  };
}

export function studyCoachPrompt(coach: MaiaCoach): string {
  const sourceInstruction = coach.sourceMode === "course"
    ? "Use only the retrieved course-library evidence for course claims. If it does not answer the request, say exactly that the answer is not in the uploaded course library and offer the explicit actions below. Never silently use general knowledge or browse."
    : coach.sourceMode === "general"
      ? "Start with the visible heading 'Supplemental nursing knowledge — not found in your course library.' Keep this separate from course-grounded claims."
      : "Online research is not available unless a server-owned provider is configured. Do not invent search results; explain that online research is unavailable and offer the other actions.";
  const plan = coach.steps.map((item: MaiaCoachStep) => `${item.status.toUpperCase()}: ${item.title} — ${item.description}`).join("\n");
  return [
    "COACHING OBJECTIVE:",
    coach.objective,
    `INTENT: ${coach.intent}`,
    coach.examDate ? `EXAM DATE: ${coach.examDate}` : "",
    coach.availableMinutes ? `AVAILABLE TIME: ${coach.availableMinutes} minutes` : "",
    `CURRENT PLAN:\n${plan}`,
    `SOURCE MODE: ${coach.sourceMode}`,
    sourceInstruction,
    "Teach the current objective, then recommend the next activity. Preserve this plan when answering a direct follow-up.",
    "Never claim to have used excluded files. Do not present a course claim without retrieved evidence.",
  ].filter(Boolean).join("\n");
}