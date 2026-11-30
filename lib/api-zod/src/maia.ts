import { z } from "zod";

export const MAIA_CONTRACT_VERSION = 1 as const;

const safeText = (max: number) =>
  z.string().trim().min(1).max(max).refine(
    (value) => !/<\s*(script|style|iframe|object|embed|svg)\b/i.test(value)
      && !/javascript\s*:/i.test(value),
    "Unsafe markup is not allowed",
  );

const blockId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/);

export const maiaSourceRefSchema = z.object({
  id: z.string().min(1).max(160),
  label: safeText(200),
  fileId: z.string().min(1).max(160).optional(),
  sourceUnitId: z.string().min(1).max(160).optional(),
  pageStart: z.number().int().min(1).max(100_000).nullable().optional(),
  pageEnd: z.number().int().min(1).max(100_000).nullable().optional(),
  section: z.string().max(300).nullable().optional(),
  excerpt: safeText(800).optional(),
}).strict();

export type MaiaSourceRef = {
  id: string;
  label: string;
  fileId?: string;
  sourceUnitId?: string;
  pageStart?: number | null;
  pageEnd?: number | null;
  section?: string | null;
  excerpt?: string;
};

const blockMeta = {
  version: z.literal(MAIA_CONTRACT_VERSION),
  id: blockId,
  state: z.enum(["ready", "incomplete", "dismissed"]),
  sourceRefs: z.array(maiaSourceRefSchema).max(8).default([]),
};

const markdownBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("markdown"),
  markdown: safeText(20_000),
}).strict();

const quizBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("quiz"),
  prompt: safeText(2_000),
  options: z.array(z.object({
    id: blockId,
    label: safeText(500),
  }).strict()).min(2).max(8),
  correctOptionId: blockId,
  rationale: safeText(4_000).optional(),
}).strict().superRefine((value, context) => {
  if (!value.options.some((option) => option.id === value.correctOptionId)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["correctOptionId"],
      message: "correctOptionId must reference an option",
    });
  }
});

const flashcardBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("flashcard"),
  front: safeText(2_000),
  back: safeText(4_000),
}).strict();

const tableBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("table"),
  caption: safeText(500).optional(),
  columns: z.array(z.object({ id: blockId, label: safeText(200) }).strict()).min(1).max(8),
  rows: z.array(z.object({
    id: blockId,
    cells: z.array(safeText(500)).min(1).max(8),
  }).strict()).min(1).max(20),
}).strict().superRefine((value, context) => {
  for (const [index, row] of value.rows.entries()) {
    if (row.cells.length !== value.columns.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rows", index, "cells"],
        message: "Every table row must have one cell per column",
      });
    }
  }
});

const studyPlanBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("study_plan"),
  title: safeText(500),
  steps: z.array(z.object({
    id: blockId,
    title: safeText(300),
    description: safeText(1_500),
    minutes: z.number().int().min(1).max(480).optional(),
  }).strict()).min(1).max(12),
}).strict();

const diagramType = z.enum(["flowchart", "concept_map", "timeline", "comparison"]);
const diagramLayout = z.enum(["flow", "radial", "timeline", "columns"]);
const diagramBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("diagram"),
  diagramType: diagramType.default("flowchart"),
  layout: diagramLayout.default("flow"),
  title: safeText(500),
  caption: safeText(800).optional(),
  altText: safeText(1_000).default("A readable outline of this visual explanation."),
  nodes: z.array(z.object({
    id: blockId,
    label: safeText(300),
    detail: safeText(1_000).optional(),
    date: safeText(80).optional(),
    group: safeText(120).optional(),
    side: z.enum(["left", "right"]).optional(),
  }).strict()).min(1).max(24),
  edges: z.array(z.object({
    from: blockId,
    to: blockId,
    label: safeText(200).optional(),
  }).strict()).max(48),
}).strict().superRefine((value, context) => {
  const ids = new Set(value.nodes.map((node) => node.id));
  if (ids.size !== value.nodes.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["nodes"],
      message: "Diagram node IDs must be unique",
    });
  }
  value.edges.forEach((edge, index) => {
    if (!ids.has(edge.from) || !ids.has(edge.to)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["edges", index],
        message: "Diagram edges must reference declared nodes",
      });
    }
    if (edge.from === edge.to) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["edges", index],
        message: "Diagram edges cannot point to the same node",
      });
    }
  });
});

const imageDataUrl = z.string()
  .max(8_000_000)
  .regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, "Only bounded raster images are allowed");
const illustrationBlockSchema = z.object({
  ...blockMeta,
  kind: z.literal("illustration"),
  status: z.enum(["loading", "ready", "error", "cancelled"]),
  prompt: safeText(500),
  altText: safeText(500),
  attributionLabel: z.literal("AI-generated illustration"),
  imageDataUrl: imageDataUrl.optional(),
  errorMessage: safeText(500).optional(),
  retryable: z.boolean().default(false),
}).strict().superRefine((value, context) => {
  if (value.status === "ready" && !value.imageDataUrl) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["imageDataUrl"],
      message: "A ready illustration must include an image",
    });
  }
  if (value.status === "error" && !value.errorMessage) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["errorMessage"],
      message: "An illustration error must explain what happened",
    });
  }
});

export const maiaBlockSchema = z.union([
  markdownBlockSchema,
  quizBlockSchema,
  flashcardBlockSchema,
  tableBlockSchema,
  studyPlanBlockSchema,
  diagramBlockSchema,
  illustrationBlockSchema,
]);

export type MaiaBlockBase = {
  version: typeof MAIA_CONTRACT_VERSION;
  id: string;
  state: "ready" | "incomplete" | "dismissed";
  sourceRefs: MaiaSourceRef[];
};

export type MaiaBlock =
  | (MaiaBlockBase & { kind: "markdown"; markdown: string })
  | (MaiaBlockBase & {
    kind: "quiz";
    prompt: string;
    options: Array<{ id: string; label: string }>;
    correctOptionId: string;
    rationale?: string;
  })
  | (MaiaBlockBase & { kind: "flashcard"; front: string; back: string })
  | (MaiaBlockBase & {
    kind: "table";
    caption?: string;
    columns: Array<{ id: string; label: string }>;
    rows: Array<{ id: string; cells: string[] }>;
  })
  | (MaiaBlockBase & {
    kind: "study_plan";
    title: string;
    steps: Array<{ id: string; title: string; description: string; minutes?: number }>;
  })
  | (MaiaBlockBase & {
    kind: "diagram";
    diagramType: z.infer<typeof diagramType>;
    layout: z.infer<typeof diagramLayout>;
    title: string;
    caption?: string;
    altText: string;
    nodes: Array<{ id: string; label: string; detail?: string; date?: string; group?: string; side?: "left" | "right" }>;
    edges: Array<{ from: string; to: string; label?: string }>;
  })
  | (MaiaBlockBase & {
    kind: "illustration";
    status: "loading" | "ready" | "error" | "cancelled";
    prompt: string;
    altText: string;
    attributionLabel: "AI-generated illustration";
    imageDataUrl?: string;
    errorMessage?: string;
    retryable: boolean;
  });

export const maiaStudyIntentSchema = z.enum([
  "direct_question",
  "teach_concept",
  "exam_preparation",
  "review",
  "practice",
  "resource_request",
]);

export const maiaSourceModeSchema = z.enum(["course", "general", "online"]);

export const maiaCoachActionSchema = z.object({
  kind: z.enum([
    "accept_activity",
    "different_resource",
    "direct_answer",
    "general_knowledge",
    "online_research",
    "revise_plan",
  ]),
  label: safeText(160),
  prompt: safeText(1_000),
  sourceMode: maiaSourceModeSchema,
}).strict();

export const maiaCoachStepSchema = z.object({
  id: blockId,
  title: safeText(300),
  description: safeText(1_500),
  minutes: z.number().int().min(1).max(480).optional(),
  status: z.enum(["upcoming", "current", "complete"]),
}).strict();

export const maiaCoachSchema = z.object({
  objective: safeText(1_000),
  intent: maiaStudyIntentSchema,
  examDate: z.string().date().nullable(),
  availableMinutes: z.number().int().min(1).max(100_000).nullable(),
  sourceMode: maiaSourceModeSchema,
  readySourceCount: z.number().int().min(0).max(100),
  excludedFileIds: z.array(z.string().min(1).max(160)).max(100),
  currentStepId: blockId.nullable(),
  completedStepIds: z.array(blockId).max(12),
  steps: z.array(maiaCoachStepSchema).max(12),
  nextAction: maiaCoachActionSchema.nullable(),
  actions: z.array(maiaCoachActionSchema).max(6),
}).strict();

export type MaiaStudyIntent = z.infer<typeof maiaStudyIntentSchema>;
export type MaiaSourceMode = z.infer<typeof maiaSourceModeSchema>;
export type MaiaCoachAction = z.infer<typeof maiaCoachActionSchema>;
export type MaiaCoachStep = z.infer<typeof maiaCoachStepSchema>;
export type MaiaCoach = z.infer<typeof maiaCoachSchema>;

export const maiaStreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    messageId: z.string().min(1).max(160),
  }).strict(),
  z.object({
    type: z.literal("text_delta"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    content: z.string().max(4_000),
  }).strict(),
  z.object({
    type: z.literal("citation"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    citation: maiaSourceRefSchema,
  }).strict(),
  z.object({
    type: z.literal("block"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    block: maiaBlockSchema,
  }).strict(),
  z.object({
    type: z.literal("coach"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    coach: maiaCoachSchema,
  }).strict(),
  z.object({
    type: z.literal("complete"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    messageId: z.string().min(1).max(160),
    blockIds: z.array(blockId).max(32),
  }).strict(),
  z.object({
    type: z.literal("error"),
    version: z.literal(MAIA_CONTRACT_VERSION),
    code: z.string().regex(/^[a-z0-9_]{1,64}$/),
    message: safeText(500),
    fatal: z.boolean(),
    retryable: z.boolean(),
  }).strict(),
]);

export type MaiaStreamEvent =
  | { type: "start"; version: typeof MAIA_CONTRACT_VERSION; messageId: string }
  | { type: "text_delta"; version: typeof MAIA_CONTRACT_VERSION; content: string }
  | { type: "citation"; version: typeof MAIA_CONTRACT_VERSION; citation: MaiaSourceRef }
  | { type: "block"; version: typeof MAIA_CONTRACT_VERSION; block: MaiaBlock }
  | { type: "coach"; version: typeof MAIA_CONTRACT_VERSION; coach: MaiaCoach }
  | {
    type: "complete";
    version: typeof MAIA_CONTRACT_VERSION;
    messageId: string;
    blockIds: string[];
  }
  | {
    type: "error";
    version: typeof MAIA_CONTRACT_VERSION;
    code: string;
    message: string;
    fatal: boolean;
    retryable: boolean;
  };

export const maiaHistoryMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(20_000),
  studyMode: z.boolean().optional(),
  blocks: z.array(maiaBlockSchema).max(32).optional(),
  citations: z.array(maiaSourceRefSchema).max(8).optional(),
}).strict();

export type MaiaHistoryMessage = {
  role: "user" | "assistant";
  content: string;
  studyMode?: boolean;
  blocks?: MaiaBlock[];
  citations?: MaiaSourceRef[];
};

export const maiaLearningStateSchema = z.record(
  z.string().min(1).max(160),
  z.object({
    revealed: z.boolean().optional(),
    selectedOptionId: blockId.optional(),
    submitted: z.boolean().optional(),
    completed: z.boolean().optional(),
    completedStepIds: z.array(blockId).max(12).optional(),
  }).strict(),
).refine((value) => Object.keys(value).length <= 128, "Too many learning-state entries");

export const maiaConversationSettingsSchema = z.object({
  studyMode: z.boolean().default(false),
  sourceMode: maiaSourceModeSchema.default("course"),
  excludedFileIds: z.array(z.string().min(1).max(160)).max(100).default([]),
  coach: maiaCoachSchema.nullable().default(null),
  learningState: maiaLearningStateSchema.default({}),
}).strict();

export type MaiaLearningStateRecord = z.infer<typeof maiaLearningStateSchema>;
export type MaiaConversationSettings = z.infer<typeof maiaConversationSettingsSchema>;

export const maiaMessageMetadataSchema = z.object({
  studyMode: z.boolean().default(false),
  blocks: z.array(maiaBlockSchema).max(32).default([]),
  citations: z.array(maiaSourceRefSchema).max(8).default([]),
  coach: maiaCoachSchema.nullable().default(null),
}).strict();

export type MaiaMessageMetadata = z.infer<typeof maiaMessageMetadataSchema>;

export function isMaiaStreamEvent(value: unknown): value is MaiaStreamEvent {
  return maiaStreamEventSchema.safeParse(value).success;
}

