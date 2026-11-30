// Export your models here. Add one export per file
// export * from "./posts";
//
// Each model/table should ideally be split into different files.
// Each model/table should define a Drizzle table, insert schema, and types:
//
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

export * from "./conversations";
export * from "./messages";
export * from "./users";
export * from "./affiliates";
export * from "./pathways";
export * from "./pathwayGenerations";
export * from "./credits";
export * from "./nclex";
export * from "./files";
export * from "./medMath";
export * from "./dashboard";
export * from "./library";
export * from "./accountRecovery";
export * from "./aiUsage";
export * from "./modelOrders";
export * from "./modelInquiries";
