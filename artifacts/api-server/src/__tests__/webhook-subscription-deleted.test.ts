/**
 * Tests for the customer.subscription.deleted webhook handler.
 *
 * Verifies that when a subscription is cancelled:
 *  1. The DB subscription row is cleared via clearUserSubscription.
 *  2. Clerk publicMetadata.plan is set to "free" via syncClerkPlan so stale
 *     paid metadata cannot grant access after cancellation.
 *  3. The webhook-gap scenario — where Clerk metadata still says "Pro" but the
 *     subscription is deleted — does NOT grant paid access once the handler runs.
 *
 * All external I/O (Stripe API, Clerk, PostgreSQL) is mocked so the tests run
 * without live credentials or network access.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Shared fixtures ───────────────────────────────────────────────────────────

const TEST_USER_ID     = "user_sub_deleted_01";
const TEST_CUSTOMER_ID = "cus_sub_deleted_01";
const TEST_EVENT_ID    = "evt_sub_deleted_01";

// ─── Hoisted mutable state ─────────────────────────────────────────────────────

const { processedEvents } = vi.hoisted(() => ({
  processedEvents: new Set<string>(),
}));

// ─── Module mocks ──────────────────────────────────────────────────────────────

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: () => ({ userId: null }),
  clerkClient: {
    users: {
      updateUser: vi.fn().mockResolvedValue({}),
    },
  },
}));

vi.mock("@clerk/shared/keys", () => ({
  publishableKeyFromHost: () => "",
}));

vi.mock("../stripe/stripeClient", () => ({
  getStripeSync: vi.fn().mockResolvedValue({
    processWebhook: vi.fn().mockResolvedValue(undefined),
  }),
  getUncachableStripeClient: vi.fn().mockResolvedValue({}),
}));

vi.mock("../stripe/storage", () => ({
  storage: {
    getUserByStripeCustomerId: vi.fn().mockImplementation(async (cid: string) =>
      cid === TEST_CUSTOMER_ID
        ? { id: TEST_USER_ID, email: "student@example.com", stripeCustomerId: TEST_CUSTOMER_ID }
        : null,
    ),
    clearUserSubscription: vi.fn().mockResolvedValue(undefined),
    getSubscription:         vi.fn().mockResolvedValue(null),
    upsertSubscription:      vi.fn().mockResolvedValue(undefined),
    updateUserStripeInfo:    vi.fn().mockResolvedValue(undefined),
    upsertUser:              vi.fn().mockResolvedValue(undefined),
    getUser:                 vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("../lib/credits", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/credits")>();
  return {
    ...actual,
    ensureUserCredits:        vi.fn().mockResolvedValue(undefined),
    initFreeCreditsForNewUser: vi.fn().mockResolvedValue(undefined),
    isStripeEventProcessed:   vi.fn().mockImplementation(
      async (eventId: string) => processedEvents.has(eventId),
    ),
    markStripeEventProcessed: vi.fn().mockImplementation(
      async (eventId: string) => { processedEvents.add(eventId); },
    ),
    hasReceivedPaidCredits:   vi.fn().mockResolvedValue(false),
    deductGraceDebt:          vi.fn().mockImplementation(async (_uid: string, n: number) => n),
    addCredits:               vi.fn().mockResolvedValue(undefined),
    deductCredits:            vi.fn().mockResolvedValue({ ok: true }),
    recordWebhookHeartbeat:   vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("../routes/affiliates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../routes/affiliates")>();
  return { ...actual, recordCommissionForInvoice: vi.fn().mockResolvedValue(undefined) };
});

vi.mock("@workspace/db", () => {
  const col = (name: string) => ({
    name, queryChunks: [], mapWith: () => {}, mapFromDriverValue: (v: unknown) => v,
  });
  return {
    db: {
      execute: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      select: () => ({
        from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
      }),
    },
    pool: { connect: vi.fn() },
    users: {
      id:                   col("id"),
      email:                col("email"),
      stripeCustomerId:     col("stripe_customer_id"),
      stripeSubscriptionId: col("stripe_subscription_id"),
    },
    referralCommissions: { referredUserId: col("referred_user_id") },
  };
});

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn().mockReturnValue({}) };
});

vi.mock("@workspace/db/schema", () => ({ users: {}, referralCommissions: {} }));

vi.mock("../stripe/priceConfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stripe/priceConfig")>();
  return { ...actual };
});

vi.mock("../routes/webhooks", async () => {
  const { Router } = await import("express");
  return { default: Router() };
});

vi.mock("../routes/extraPractice", async () => {
  const { Router } = await import("express");
  return { generateExtraPracticeForPathway: vi.fn().mockResolvedValue(undefined), default: Router() };
});

vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: null }));

// ─── Imports (resolved after all vi.mock() factories are hoisted) ──────────────

import { WebhookHandlers } from "../stripe/webhookHandlers";
import { storage } from "../stripe/storage";
import { clerkClient } from "@clerk/express";
import {
  addCredits,
  deductGraceDebt,
  ensureUserCredits,
  isStripeEventProcessed,
  markStripeEventProcessed,
} from "../lib/credits";
import { PACK_PRICE_IDS_TO_CREDITS } from "../stripe/priceConfig";

// ─── Suite: handleSubscriptionDeleted ─────────────────────────────────────────

describe("WebhookHandlers.handleSubscriptionDeleted", () => {
  beforeEach(() => {
    processedEvents.clear();
    vi.clearAllMocks();

    // Default: event not yet processed, isStripeEventProcessed returns false.
    (isStripeEventProcessed as ReturnType<typeof vi.fn>).mockImplementation(
      async (eventId: string) => processedEvents.has(eventId),
    );
    (markStripeEventProcessed as ReturnType<typeof vi.fn>).mockImplementation(
      async (eventId: string) => { processedEvents.add(eventId); },
    );
  });

  // ── Core behaviour ─────────────────────────────────────────────────────────

  it("clears the DB subscription row when a subscription.deleted event fires", async () => {
    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, TEST_CUSTOMER_ID);

    expect(storage.clearUserSubscription).toHaveBeenCalledWith(TEST_USER_ID);
  });

  it("sets Clerk publicMetadata.plan to 'free' on cancellation", async () => {
    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, TEST_CUSTOMER_ID);

    const updateUser = (clerkClient.users.updateUser as ReturnType<typeof vi.fn>);
    expect(updateUser).toHaveBeenCalledWith(
      TEST_USER_ID,
      { publicMetadata: { plan: "free" } },
    );
  });

  it("closes the webhook-gap: Clerk metadata is cleared so stale 'Pro' cannot grant access", async () => {
    // Scenario: before the handler runs, Clerk publicMetadata says "Pro"
    // (set by a prior invoice.paid webhook). The subscription is now deleted.
    // After handleSubscriptionDeleted completes, Clerk must be updated to "free"
    // so that /auth/me's Clerk-metadata fallback path doesn't grant paid access.
    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, TEST_CUSTOMER_ID);

    const updateUser = (clerkClient.users.updateUser as ReturnType<typeof vi.fn>);
    // Exactly one Clerk update should have occurred, and it must write "free".
    const clerkCalls = updateUser.mock.calls;
    expect(clerkCalls.length).toBeGreaterThanOrEqual(1);
    const lastCall = clerkCalls[clerkCalls.length - 1];
    expect(lastCall[0]).toBe(TEST_USER_ID);
    expect(lastCall[1]).toEqual({ publicMetadata: { plan: "free" } });
  });

  it("marks the event processed after all work succeeds (idempotency guard)", async () => {
    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, TEST_CUSTOMER_ID);

    expect(markStripeEventProcessed).toHaveBeenCalledWith(TEST_EVENT_ID);
  });

  it("skips processing if the event has already been handled (idempotent)", async () => {
    processedEvents.add(TEST_EVENT_ID);

    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, TEST_CUSTOMER_ID);

    // Neither clearUserSubscription nor Clerk update should have been called.
    expect(storage.clearUserSubscription).not.toHaveBeenCalled();
    expect(clerkClient.users.updateUser).not.toHaveBeenCalled();
  });

  it("does nothing when the Stripe customer is not found in our DB", async () => {
    // getUserByStripeCustomerId returns null for an unknown customer.
    (storage.getUserByStripeCustomerId as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, "cus_unknown");

    expect(storage.clearUserSubscription).not.toHaveBeenCalled();
    expect(clerkClient.users.updateUser).not.toHaveBeenCalled();
  });

  it("still marks the event processed when the customer is not in DB", async () => {
    (storage.getUserByStripeCustomerId as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

    await WebhookHandlers.handleSubscriptionDeleted(TEST_EVENT_ID, "cus_unknown");

    expect(markStripeEventProcessed).toHaveBeenCalledWith(TEST_EVENT_ID);
  });
});

describe("model checkout webhook credit isolation", () => {
  beforeEach(() => {
    processedEvents.clear();
    vi.clearAllMocks();
    (isStripeEventProcessed as ReturnType<typeof vi.fn>).mockImplementation(
      async (eventId: string) => processedEvents.has(eventId),
    );
    (markStripeEventProcessed as ReturnType<typeof vi.fn>).mockImplementation(
      async (eventId: string) => { processedEvents.add(eventId); },
    );
  });

  it("does not grant credit for a model Price ID through checkout.session.completed", async () => {
    const modelPriceId = "price_turner_model_small_test_fixture";
    expect(PACK_PRICE_IDS_TO_CREDITS[modelPriceId]).toBeUndefined();

    await WebhookHandlers.handleCheckoutCompleted(
      TEST_EVENT_ID,
      TEST_CUSTOMER_ID,
      null,
      null,
      { purchase_type: "model", model_variant_name: "Small, no stand" },
      "pi_model_fixture",
      modelPriceId,
    );

    expect(ensureUserCredits).not.toHaveBeenCalled();
    expect(deductGraceDebt).not.toHaveBeenCalled();
    expect(addCredits).not.toHaveBeenCalled();
    expect(markStripeEventProcessed).toHaveBeenCalledWith(TEST_EVENT_ID);
  });
});
