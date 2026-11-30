import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import { attachPoolErrorHandler, DATABASE_POOL_OPTIONS } from "./poolLifecycle";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...DATABASE_POOL_OPTIONS,
});
attachPoolErrorHandler(pool, "application", (record) => {
  console.error(JSON.stringify({ ...record, message: "PostgreSQL idle connection removed" }));
});
export const db = drizzle(pool, { schema });

export * from "./schema";
export { attachPoolErrorHandler, DATABASE_POOL_OPTIONS } from "./poolLifecycle";
