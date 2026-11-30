import { pgTable, text, integer, boolean, timestamp, jsonb, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const pathways = pgTable("pathways", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  category: text("category"),
  difficulty: text("difficulty"),
  status: text("status").$type<PathwayStatus>().notNull().default("ai-generated"), // official | ai-generated | pending | community
  userId: text("user_id"),
  sourceFiles: jsonb("source_files").$type<string[]>(),
  shareToken: text("share_token").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const pathwayModules = pgTable("pathway_modules", {
  id: text("id").primaryKey(),
  pathwayId: text("pathway_id").notNull().references(() => pathways.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  order: integer("order").notNull().default(0),
  minQuizScore: integer("min_quiz_score").notNull().default(70),
});

export const pathwaySteps = pgTable("pathway_steps", {
  id: text("id").primaryKey(),
  moduleId: text("module_id").notNull().references(() => pathwayModules.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // lesson | quiz | checkpoint | flashcard | true_false | fill_blank | drag_drop | case_study | mnemonic | summary | challenge
  title: text("title").notNull(),
  content: text("content"),
  question: text("question"),
  options: jsonb("options").$type<string[]>(),
  correct: integer("correct"),
  explanation: text("explanation"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  order: integer("order").notNull().default(0),
});

export const pathwayStepProgress = pgTable("pathway_step_progress", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull(),
  pathwayId: text("pathway_id").notNull(),
  moduleId: text("module_id").notNull(),
  stepId: text("step_id").notNull(),
  completed: boolean("completed").notNull().default(false),
  correct: boolean("correct"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => ({
  // Step ids (e.g. "s1", "s2") are only unique within a pathway, not
  // globally — scoping the uniqueness (and every lookup) to
  // (user, pathway, step) instead of (user, step) prevents a student's
  // progress on one pathway from being read as, or overwritten by,
  // progress on a same-id step in a different pathway.
  uniqUserPathwayStep: unique().on(t.userId, t.pathwayId, t.stepId),
}));

export const reviewItems = pgTable("review_items", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(), // flashcard | question
  refId: text("ref_id").notNull(),
  pathwayId: text("pathway_id").references(() => pathways.id, { onDelete: "cascade" }),
  front: text("front"),
  back: text("back"),
  question: text("question"),
  options: jsonb("options").$type<string[]>(),
  correct: integer("correct"),
  explanation: text("explanation"),
  sourceLabel: text("source_label"),
  interval: integer("interval").notNull().default(1),
  easeFactor: integer("ease_factor").notNull().default(250), // x100, e.g. 250 = 2.50
  repetitions: integer("repetitions").notNull().default(0),
  dueDate: timestamp("due_date", { withTimezone: true }).defaultNow().notNull(),
  lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  uniqUserItem: unique().on(t.userId, t.kind, t.refId),
}));

export const userStreaks = pgTable("user_streaks", {
  userId: text("user_id").primaryKey(),
  currentStreak: integer("current_streak").notNull().default(0),
  longestStreak: integer("longest_streak").notNull().default(0),
  lastActiveDate: text("last_active_date"), // YYYY-MM-DD
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id").primaryKey(),
  remindersEnabled: boolean("reminders_enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const drugFacts = pgTable("drug_facts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  drugId: text("drug_id").notNull(),
  drugName: text("drug_name").notNull(),
  drugClass: text("drug_class").notNull().default(""),
  factType: text("fact_type").notNull(), // mechanism | side_effects | nursing | safety | recognition
  front: text("front").notNull(),
  back: text("back").notNull(),
  quizOptions: jsonb("quiz_options").$type<Array<{ key: string; text: string }>>(),
  quizCorrect: text("quiz_correct"),
  source: text("source").notNull().default("fda_ai"), // fda_ai | ai_only
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  uniqDrugFact: unique().on(t.drugId, t.factType, t.front),
}));

export const insertPathwaySchema = createInsertSchema(pathways);
export const insertPathwayModuleSchema = createInsertSchema(pathwayModules);
export const insertPathwayStepSchema = createInsertSchema(pathwaySteps);

export type Pathway = typeof pathways.$inferSelect;
export type InsertPathway = typeof pathways.$inferInsert;
export type PathwayModule = typeof pathwayModules.$inferSelect;
export type InsertPathwayModule = typeof pathwayModules.$inferInsert;
export type PathwayStep = typeof pathwaySteps.$inferSelect;
export type InsertPathwayStep = typeof pathwaySteps.$inferInsert;
export type PathwayStepProgress = typeof pathwayStepProgress.$inferSelect;
export type ReviewItem = typeof reviewItems.$inferSelect;
export type InsertReviewItem = typeof reviewItems.$inferInsert;
export type UserStreak = typeof userStreaks.$inferSelect;
export type UserPreference = typeof userPreferences.$inferSelect;
export type DrugFact = typeof drugFacts.$inferSelect;
export type InsertDrugFact = typeof drugFacts.$inferInsert;

export const pathwayStatuses = ["official", "ai-generated", "pending", "community"] as const;

export type PathwayStatus = (typeof pathwayStatuses)[number];
