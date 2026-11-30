import { db, users } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

export class Storage {
  async getProduct(productId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE id = ${productId}`
    );
    return result.rows[0] || null;
  }

  async listProductsWithPrices(active = true) {
    const result = await db.execute(sql`
      WITH paginated_products AS (
        SELECT id, name, description, metadata, active
        FROM stripe.products
        WHERE active = ${active}
        ORDER BY id
      )
      SELECT
        p.id as product_id,
        p.name as product_name,
        p.description as product_description,
        p.metadata as product_metadata,
        pr.id as price_id,
        pr.unit_amount,
        pr.currency,
        pr.recurring,
        pr.active as price_active
      FROM paginated_products p
      LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
      ORDER BY pr.unit_amount ASC
    `);
    return result.rows;
  }

  async getSubscription(subscriptionId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }

  async getUser(id: string) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByStripeCustomerId(customerId: string) {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.stripeCustomerId, customerId));
    return user ?? null;
  }

  async upsertUser(id: string, email: string | null, createdAt?: Date) {
    const [user] = await db
      .insert(users)
      .values({ id, email, ...(createdAt ? { createdAt } : {}) })
      .onConflictDoUpdate({
        target: users.id,
        set: { email, ...(createdAt ? { createdAt } : {}) },
      })
      .returning();
    return user;
  }

  async updateUserStripeInfo(userId: string, info: {
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    tierExpiresAt?: Date | null;
  }) {
    const [user] = await db
      .update(users)
      .set(info)
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async clearUserSubscription(userId: string) {
    const [user] = await db
      .update(users)
      .set({ stripeSubscriptionId: null, tierExpiresAt: null })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  /**
   * Repair (or create) a local stripe.subscriptions row so that getPlanName()
   * resolves the correct tier without requiring the webhook to have fired.
   *
   * The stripe-replit-sync schema (migration 0042 + 0048) stores every
   * subscription as a single `_raw_data` jsonb blob; all named columns
   * (status, customer, metadata, …) are STORED GENERATED from it.  We must
   * write only the two writable columns:
   *   - `_raw_data`   — the full Stripe subscription payload with `planName`
   *                     injected into its `metadata` object
   *   - `_account_id` — FK to stripe.accounts (NOT NULL); fetched at runtime
   *
   * The generated primary-key column `id` derives from `_raw_data->>'id'`,
   * so the conflict target is the named constraint `subscriptions_pkey`.
   */
  async upsertSubscription(
    subscriptionId: string,
    stripePayload: Record<string, unknown>,
    planName: string,
  ): Promise<void> {
    // Inject planName into the metadata field so the GENERATED metadata column
    // carries it, enabling getPlanName() to resolve the correct tier directly.
    const rawData = JSON.stringify({
      ...stripePayload,
      id: subscriptionId,
      metadata: {
        ...((stripePayload.metadata as Record<string, unknown>) ?? {}),
        planName,
      },
    });

    // _account_id is NOT NULL and references stripe.accounts.
    const acctResult = await db.execute(sql`SELECT id FROM stripe.accounts LIMIT 1`);
    const accountId = (acctResult.rows[0] as Record<string, unknown>)?.id as string | undefined;
    if (!accountId) {
      throw new Error(
        "upsertSubscription: no row in stripe.accounts — cannot repair subscription row",
      );
    }

    // All named columns are GENERATED from _raw_data; write only the two
    // writable columns. The conflict is on the generated PK (id).
    await db.execute(sql`
      INSERT INTO stripe.subscriptions (_raw_data, _account_id)
      VALUES (${rawData}::jsonb, ${accountId})
      ON CONFLICT ON CONSTRAINT subscriptions_pkey DO UPDATE
        SET _raw_data = EXCLUDED._raw_data
    `);
  }
}

export const storage = new Storage();
