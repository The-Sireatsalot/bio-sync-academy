import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { attachPoolErrorHandler, DATABASE_POOL_OPTIONS } from "../../../../lib/db/src/poolLifecycle";
type Pool = typeof import("../../../../lib/db/src/index").pool;

const { report } = vi.hoisted(() => ({ report: vi.fn() }));
vi.mock("../lib/logger", () => ({ logger: { error: report, warn: vi.fn() } }));

// Exercise real pg-pool eviction and query acquisition with an in-memory client.
// No PostgreSQL socket is opened and no statement reaches any database.
class MemoryClient extends EventEmitter {
  _queryable = true;
  _ending = false;
  ended = false;
  connect(callback: (error?: Error) => void) { queueMicrotask(() => callback()); }
  query(_text: unknown, _values: unknown, callback: (error: null, result: { rows: unknown[] }) => void) {
    queueMicrotask(() => callback(null, { rows: [] }));
  }
  end(callback?: () => void) {
    this.ended = true;
    this._ending = true;
    this.emit("end");
    callback?.();
  }
  ref() {}
  unref() {}
}

describe("application and StripeSync pg pool lifecycle", () => {
  let applicationPool: Pool;
  let syncPool: Pool;
  let secondSyncPool: Pool;
  const replacementPools = new Set<Pool>();
  let logSpy: ReturnType<typeof vi.spyOn>;
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@localhost:1/fixture");
    vi.stubEnv("REPLIT_CONNECTORS_HOSTNAME", "");
    vi.stubEnv("STRIPE_SK", "sk_test_fixture_only");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture_only");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture_only");
    logSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    applicationPool = (await import("../../../../lib/db/src/index")).pool;
    const querySpy = vi.spyOn(Object.getPrototypeOf(applicationPool), "query");
    const { getStripeSync } = await import("../stripe/stripeClient");
    const sync = await getStripeSync();
    syncPool = sync.postgresClient.pool;
    // Constructor performs no query; listener is installed before callers gain access.
    expect(querySpy).not.toHaveBeenCalled();
    expect(syncPool.totalCount).toBe(0);
    expect(syncPool.listenerCount("error")).toBe(1);
    secondSyncPool = (await getStripeSync()).postgresClient.pool;
    expect(secondSyncPool).toBe(syncPool);
    expect(secondSyncPool.listenerCount("error")).toBe(1);
    querySpy.mockRestore();
  });
  afterAll(async () => {
    await Promise.all(
      [...new Set([applicationPool, syncPool, secondSyncPool, ...replacementPools].filter(Boolean))]
        .filter(pool => !pool.ending).map(pool => pool.end()),
    );
    logSpy?.mockRestore();
    vi.unstubAllEnvs();
  });
  it.each(["application", "stripe_sync"] as const)("%s pool error is handled without throwing and logs no secrets", (name) => {
    const pool = name === "application" ? applicationPool : syncPool;
    const error = Object.assign(new Error("sensitive password and customer data MUST NOT LOG"), { code: "57P01" });
    expect(() => pool.emit("error", error)).not.toThrow();
    const record = name === "application"
      ? JSON.parse(String(logSpy.mock.calls.at(-1)?.[0]))
      : report.mock.calls.at(-1)?.[0];
    expect(record).toEqual(expect.objectContaining({ component: "postgres_pool", pool: name, code: "57P01" }));
    expect(JSON.stringify(record)).not.toMatch(/sensitive|password|customer data/);
    expect(pool.listenerCount("error")).toBe(1);
    expect(pool.options).toEqual(expect.objectContaining(DATABASE_POOL_OPTIONS));
  });
  it.each(["application", "stripe_sync"] as const)("%s evicts failed idle client and the NEXT QUERY creates a fresh connection", async (name) => {
    const pool = name === "application" ? applicationPool : syncPool;
    // Replace only the client transport in this test, retaining the production pool/listener.
    (pool as unknown as { Client: typeof MemoryClient }).Client = MemoryClient;
    const first = await pool.connect();
    const memory = first as unknown as MemoryClient;
    first.release();
    expect(pool.idleCount).toBe(1);
    expect(() => memory.emit("error", Object.assign(new Error("terminated"), { code: "57P01" }))).not.toThrow();
    expect(memory.ended).toBe(true);
    expect(pool.totalCount).toBe(0);
    if (name === "stripe_sync") {
      const { getStripeSync } = await import("../stripe/stripeClient");
      // Idle eviction is connection-level: the pool is still usable and cached.
      expect((await getStripeSync()).postgresClient.pool).toBe(pool);
      expect(pool.ending).toBe(false);
    }
    let acquired: unknown;
    pool.once("connect", (client: unknown) => { acquired = client; });
    await pool.query("SELECT 1");
    expect(acquired).not.toBe(first);
    expect(acquired).toBeInstanceOf(MemoryClient);
    expect(pool.totalCount).toBe(1);
    expect(pool.listenerCount("error")).toBe(1);
  });
  it("a failing log sink does not turn pool.error into a process crash", async () => {
    const PoolConstructor = applicationPool.constructor as new (options: typeof DATABASE_POOL_OPTIONS) => Pool;
    const pool = new PoolConstructor(DATABASE_POOL_OPTIONS);
    attachPoolErrorHandler(pool, "application", () => { throw new Error("log sink unavailable"); });
    expect(() => pool.emit("error", new Error("sensitive raw error"))).not.toThrow();
    await pool.end();
  });
  it.each(["promise", "callback"] as const)("replaces an ended StripeSync pool (%s shutdown) with a working fresh pool", async (mode) => {
    const { getStripeSync } = await import("../stripe/stripeClient");
    const old = await getStripeSync();
    const oldPool = old.postgresClient.pool;
    const endPool = vi.spyOn(oldPool, "end");
    if (mode === "promise") {
      await oldPool.end();
    } else {
      await new Promise<void>(resolve => oldPool.end(resolve));
    }
    expect(oldPool.ended).toBe(true);
    await expect(oldPool.query("SELECT 1")).rejects.toThrow("Cannot use a pool after calling end");

    const [next, concurrent] = await Promise.all([getStripeSync(), getStripeSync()]);
    const freshPool = next.postgresClient.pool;
    replacementPools.add(freshPool);
    expect(next).not.toBe(old);
    expect(concurrent).toBe(next);
    expect(freshPool).not.toBe(oldPool);
    expect(freshPool.ending).toBe(false);
    expect(freshPool.ended).toBe(false);
    expect(freshPool.listenerCount("error")).toBe(1);
    (freshPool as unknown as { Client: typeof MemoryClient }).Client = MemoryClient;
    await expect(freshPool.query("SELECT 1")).resolves.toEqual({ rows: [] });
    expect(freshPool.totalCount).toBe(1);
    expect(endPool).toHaveBeenCalledTimes(1);
    endPool.mockRestore();
  });
});