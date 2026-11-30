import { pgTable, text, integer, boolean, numeric, timestamp, jsonb, unique, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const medMathProblems = pgTable("med_math_problems", {
  id: text("id").primaryKey(),
  category: text("category").notNull(), // iv_rate | infusion_time | dosage_weight | concentration | pediatric | unit_conversion | safe_range
  difficulty: integer("difficulty").notNull(), // 1 | 2 | 3
  stem: text("stem").notNull(), // clinical scenario
  question: text("question").notNull(),
  answerType: text("answer_type").notNull(), // numeric | multiple_choice
  answer: numeric("answer", { precision: 10, scale: 4 }), // numeric answer (null for MCQ where answer is in options)
  unit: text("unit"), // e.g. mL/hr, mg, gtt/min
  roundingRule: text("rounding_rule"), // whole | one_decimal | two_decimal
  tolerance: numeric("tolerance", { precision: 6, scale: 4 }).default("0"), // acceptable delta from correct answer
  options: jsonb("options").$type<string[]>(), // MCQ options
  correctOption: text("correct_option"), // MCQ correct answer string
  steps: jsonb("steps").$type<Array<{ label: string; description: string; calculation: string; result: string }>>().notNull(),
  formula: text("formula").notNull(),
  isSeed: boolean("is_seed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const medMathAttempts = pgTable("med_math_attempts", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull(),
  problemId: text("problem_id").notNull().references(() => medMathProblems.id, { onDelete: "cascade" }),
  submittedAnswer: text("submitted_answer").notNull(),
  isCorrect: boolean("is_correct").notNull(),
  timeTakenSeconds: integer("time_taken_seconds"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("med_math_attempts_user_problem_idx").on(t.userId, t.problemId),
]);

export const medMathProgress = pgTable("med_math_progress", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id").notNull(),
  category: text("category").notNull(),
  totalAttempted: integer("total_attempted").notNull().default(0),
  totalCorrect: integer("total_correct").notNull().default(0),
  lastAttemptedAt: timestamp("last_attempted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("med_math_progress_user_category_idx").on(t.userId, t.category),
  unique().on(t.userId, t.category),
]);

export const insertMedMathProblemSchema = createInsertSchema(medMathProblems);
export const insertMedMathAttemptSchema = createInsertSchema(medMathAttempts);
export const insertMedMathProgressSchema = createInsertSchema(medMathProgress);

export type MedMathProblemRow = typeof medMathProblems.$inferSelect;
export type InsertMedMathProblem = typeof medMathProblems.$inferInsert;
export type MedMathAttemptRow = typeof medMathAttempts.$inferSelect;
export type InsertMedMathAttempt = typeof medMathAttempts.$inferInsert;
export type MedMathProgressRow = typeof medMathProgress.$inferSelect;
export type InsertMedMathProgress = typeof medMathProgress.$inferInsert;
