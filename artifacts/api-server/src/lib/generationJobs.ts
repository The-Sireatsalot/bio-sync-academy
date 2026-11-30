import { db, pathwayGenerationsTable } from "@workspace/db";
import { eq, and, lt, notInArray } from "drizzle-orm";
import { logger } from "./logger";

export type GenerationStatus =
  | "queued"
  | "extracting_text"
  | "analyzing_structure"
  | "building_lessons"
  | "generating_quizzes"
  | "ready"
  | "error";

const TERMINAL_STATUSES: GenerationStatus[] = ["ready", "error"];

export interface GenerationJob {
  id: string;
  userId: string;
  status: GenerationStatus;
  progress: number;
  title: string;
  subject: string | null;
  fileIds: string[] | null;
  fileNames: string[] | null;
  targetPathwayId: string | null;
  pathwayId: string | null;
  generateExtraPractice: boolean;
  creditsCharged: number;
  refunded: boolean;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewGenerationJob {
  id: string;
  userId: string;
  title: string;
  subject?: string | null;
  fileIds?: string[];
  fileNames?: string[];
  targetPathwayId?: string | null;
  generateExtraPractice?: boolean;
  /** pathway_gen credits already charged for this job — stored so a failure can refund the exact amount. */
  creditsCharged: number;
}

/** Creates a new generation job row in "queued" status. */
export async function createGenerationJob(job: NewGenerationJob): Promise<void> {
  await db.insert(pathwayGenerationsTable).values({
    id: job.id,
    userId: job.userId,
    status: "queued",
    progress: 0,
    title: job.title,
    subject: job.subject ?? null,
    fileIds: job.fileIds ?? [],
    fileNames: job.fileNames ?? [],
    targetPathwayId: job.targetPathwayId ?? null,
    generateExtraPractice: !!job.generateExtraPractice,
    creditsCharged: job.creditsCharged,
  });
}

/** Fetches a generation job by id, or null if it doesn't exist. */
export async function getGenerationJob(id: string): Promise<GenerationJob | null> {
  const [row] = await db
    .select()
    .from(pathwayGenerationsTable)
    .where(eq(pathwayGenerationsTable.id, id));
  return (row as GenerationJob | undefined) ?? null;
}

/** Updates a generation job's mutable fields; always bumps updatedAt. */
export async function updateGenerationJob(
  id: string,
  patch: Partial<Pick<GenerationJob, "status" | "progress" | "pathwayId" | "error" | "refunded" | "creditsCharged">>,
): Promise<void> {
  await db
    .update(pathwayGenerationsTable)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(pathwayGenerationsTable.id, id));
}

/** Deletes generation job rows older than the TTL so the table can't grow forever. */
export async function pruneGenerationJobs(ttlMs = 60 * 60 * 1000): Promise<void> {
  const cutoff = new Date(Date.now() - ttlMs);
  await db.delete(pathwayGenerationsTable).where(lt(pathwayGenerationsTable.updatedAt, cutoff));
}

/**
 * Reconciles generation jobs left queued/running when the server process
 * last stopped, and retries any previously-failed refund attempts.
 *
 * This runs in two separate steps so a refund failure can never be lost:
 *
 * 1. An atomic UPDATE...RETURNING marks every non-terminal job "error"
 *    (a killed process can never resume them). Crucially it does NOT set
 *    `refunded` here — refunded is only ever set true once the credit
 *    ledger mutation actually succeeds. This statement only touches
 *    non-terminal rows, so re-running it on every startup can never
 *    re-mark an already-terminal job.
 *
 * 2. Every job that is terminal ("error"), was charged credits, and has
 *    not yet been refunded is retried here — not just the ones this
 *    startup just orphaned, but also any from a previous startup whose
 *    refund attempt failed (e.g. the credits service was down). `refund`
 *    is expected to be idempotent per genId (safe to call more than once
 *    for the same job), so a refund that partially succeeded — credited
 *    but the `refunded` flag failed to persist — is retried safely rather
 *    than double-crediting the user. `refunded` is only flipped to true
 *    after `refund` resolves, so a failed attempt leaves the row exactly
 *    as retryable on the next startup as before.
 */
export async function reconcileOrphanedGenerationJobs(
  refund: (userId: string, amount: number, genId: string) => Promise<void>,
): Promise<number> {
  const newlyOrphaned = await db
    .update(pathwayGenerationsTable)
    .set({
      status: "error",
      error: "Generation was interrupted by a server restart. Your credit refund is pending.",
      updatedAt: new Date(),
    })
    .where(notInArray(pathwayGenerationsTable.status, TERMINAL_STATUSES))
    .returning({ id: pathwayGenerationsTable.id });

  if (newlyOrphaned.length > 0) {
    logger.info({ count: newlyOrphaned.length }, "pathway-generation: reconciled orphaned jobs from previous run");
  }

  const pendingRefunds = await db
    .select({
      id: pathwayGenerationsTable.id,
      userId: pathwayGenerationsTable.userId,
      creditsCharged: pathwayGenerationsTable.creditsCharged,
    })
    .from(pathwayGenerationsTable)
    .where(
      and(
        eq(pathwayGenerationsTable.status, "error"),
        eq(pathwayGenerationsTable.refunded, false),
      ),
    );

  let refundedCount = 0;
  for (const row of pendingRefunds) {
    if (row.creditsCharged <= 0) continue;
    try {
      await refund(row.userId, row.creditsCharged, row.id);
      // Only mark refunded once the ledger mutation has actually committed —
      // if this UPDATE itself fails, the row stays refunded=false and the
      // idempotent `refund` call above safely no-ops on the next retry.
      await db
        .update(pathwayGenerationsTable)
        .set({
          refunded: true,
          error: "Generation was interrupted by a server restart. Your credits have been refunded.",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(pathwayGenerationsTable.id, row.id),
            eq(pathwayGenerationsTable.refunded, false),
          ),
        );
      refundedCount++;
    } catch (err: any) {
      logger.error(
        { genId: row.id, userId: row.userId, err: err?.message },
        "pathway-generation: refund attempt failed — will retry on next startup",
      );
    }
  }

  return refundedCount;
}
