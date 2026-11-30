import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pool } from "pg";
import { EventEmitter } from "node:events";

const pools: Pool[] = [];

// Only the transport is fake; pg's drain and end state machine remain real.
class MemoryClient extends EventEmitter {
  _queryable = true;
  _ending = false;
  connect(callback: () => void) { queueMicrotask(callback); }
  end(callback?: () => void) {
    this._ending = true;
    this.emit("end");
    callback?.();
  }
  ref() {}
  unref() {}
}

const { construct, attach } = vi.hoisted(() => ({
  construct: vi.fn(),
  attach: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  DATABASE_POOL_OPTIONS: { max: 10 },
  attachPoolErrorHandler: attach,
}));
vi.mock("../lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn() },
}));
vi.mock("stripe-replit-sync", () => ({
  StripeSync: class {
    postgresClient = { pool: new Pool() };
    constructor(...args: unknown[]) {
      pools.push(this.postgresClient.pool);
      construct(...args);
    }
  },
}));

describe("one StripeSync instance per process", () => {
  beforeEach(() => {
    vi.resetModules();
    construct.mockReset();
    attach.mockReset();
    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@localhost:1/fixture");
    vi.stubEnv("REPLIT_CONNECTORS_HOSTNAME", "");
    vi.stubEnv("STRIPE_SK", "sk_test_fixture_only");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture_only");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture_only");
  });
  afterEach(async () => {
    await Promise.all(pools.splice(0).filter(pool => !pool.ending).map(pool => pool.end()));
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("concurrent and later calls return the same instance and attach the listener once", async () => {
    const { getStripeSync } = await import("../stripe/stripeClient");
    const instances = await Promise.all(Array.from({ length: 12 }, () => getStripeSync()));
    expect(new Set(instances).size).toBe(1);
    expect(await getStripeSync()).toBe(instances[0]);
    expect(construct).toHaveBeenCalledTimes(1);
    expect(attach).toHaveBeenCalledTimes(1);
    expect(attach).toHaveBeenCalledWith(instances[0].postgresClient.pool, "stripe_sync", expect.any(Function));
  });

  it("shares a rejected initialization across concurrent callers and retries successfully", async () => {
    construct.mockImplementationOnce(() => { throw new Error("fixture init failed"); });
    const { getStripeSync } = await import("../stripe/stripeClient");
    const results = await Promise.allSettled([getStripeSync(), getStripeSync()]);
    expect(results).toEqual([
      { status: "rejected", reason: expect.objectContaining({ message: "fixture init failed" }) },
      { status: "rejected", reason: expect.objectContaining({ message: "fixture init failed" }) },
    ]);
    expect(construct).toHaveBeenCalledTimes(1);
    expect(attach).not.toHaveBeenCalled();
    const recovered = await getStripeSync();
    expect(await getStripeSync()).toBe(recovered);
    expect(construct).toHaveBeenCalledTimes(2);
    expect(attach).toHaveBeenCalledTimes(1);
  });

  it("does not cache a credential failure or repeated failed initialization", async () => {
    vi.stubEnv("STRIPE_SK", "");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const { getStripeSync } = await import("../stripe/stripeClient");
    await expect(getStripeSync()).rejects.toThrow("Stripe credentials not found");
    await expect(getStripeSync()).rejects.toThrow("Stripe credentials not found");
    expect(construct).not.toHaveBeenCalled();
    vi.stubEnv("STRIPE_SK", "sk_test_fixture_only");
    construct.mockImplementationOnce(() => { throw new Error("fixture retry failed"); });
    await expect(getStripeSync()).rejects.toThrow("fixture retry failed");
    const recovered = await getStripeSync();
    expect(await getStripeSync()).toBe(recovered);
    expect(construct).toHaveBeenCalledTimes(2);
    expect(attach).toHaveBeenCalledTimes(1);
  });

  it("waits for the old pool to drain before constructing one replacement, and closes it exactly once", async () => {
    const { getStripeSync } = await import("../stripe/stripeClient");
    const first = await getStripeSync();
    const pool = first.postgresClient.pool;
    (pool as unknown as { Client: typeof MemoryClient }).Client = MemoryClient;
    const client = await pool.connect();
    const endClient = vi.spyOn(client as unknown as MemoryClient, "end");
    const endPool = vi.spyOn(pool, "end");
    const shutdown = pool.end();
    expect(pool.ending).toBe(true);
    expect(pool.ended).toBe(false);

    const replacements = Promise.all(Array.from({ length: 12 }, () => getStripeSync()));
    await new Promise(resolve => setImmediate(resolve));
    // No replacement pool is even constructed while the old one drains.
    expect(construct).toHaveBeenCalledTimes(1);
    client.release();
    await shutdown;
    const instances = await replacements;
    expect(pool.ended).toBe(true);
    expect(new Set(instances).size).toBe(1);
    expect(instances[0]).not.toBe(first);
    expect(instances[0].postgresClient.pool.ending).toBe(false);
    expect(await getStripeSync()).toBe(instances[0]);
    expect(construct).toHaveBeenCalledTimes(2);
    expect(attach).toHaveBeenCalledTimes(2); // once for each lifetime
    expect(endPool).toHaveBeenCalledTimes(1);
    expect(endClient).toHaveBeenCalledTimes(1);
  });
});
