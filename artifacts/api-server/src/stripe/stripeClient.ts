import { attachPoolErrorHandler, DATABASE_POOL_OPTIONS } from "@workspace/db";
import Stripe from "stripe";
import { StripeSync } from "stripe-replit-sync";
import type { Pool } from "pg";
import { logger } from "../lib/logger";

export async function getStripeCredentials(): Promise<{ secretKey: string; webhookSecret?: string }> {
  // Try Replit connector proxy first
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? "depl " + process.env.WEB_REPL_RENEWAL
      : null;

  if (hostname && xReplitToken) {
    try {
      const resp = await fetch(
        `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=stripe`,
        {
          headers: { Accept: "application/json", X_REPLIT_TOKEN: xReplitToken },
          signal: AbortSignal.timeout(5_000),
        }
      );
      if (resp.ok) {
        const data = await resp.json() as { items?: Array<{ settings?: { secret_key?: string; webhook_secret?: string } }> };
        const settings = data.items?.[0]?.settings;
        if (settings?.secret_key) {
          return {
            secretKey: settings.secret_key,
            webhookSecret: settings.webhook_secret,
          };
        }
      }
    } catch {
      // fall through to env var
    }
  }

  // Fall back to direct environment variable (try STRIPE_SK then STRIPE_SECRET_KEY)
  const secretKey = process.env.STRIPE_SK || process.env.STRIPE_SECRET_KEY;
  if (secretKey) {
    return {
      secretKey,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    };
  }

  throw new Error(
    "Stripe credentials not found. Either connect Stripe via the Integrations tab " +
    "or set the STRIPE_SECRET_KEY environment variable."
  );
}

export async function getUncachableStripeClient(): Promise<Stripe> {
  const { secretKey } = await getStripeCredentials();
  return new Stripe(secretKey);
}

let stripeSync: StripeSync | undefined;
let stripeSyncInitialization: Promise<StripeSync> | undefined;
const poolShutdowns = new WeakMap<Pool, Promise<void>>();

export async function getStripeSync(): Promise<StripeSync> {
  const cached = stripeSync;
  if (cached && !cached.postgresClient.pool.ending && !cached.postgresClient.pool.ended) {
    return cached;
  }
  if (!stripeSyncInitialization) {
    stripeSyncInitialization = (async () => {
      if (cached) {
        // pg evicts individual clients on error; that does NOT end the pool.
        // Only replace an ending/ended pool, and never overlap its drain.
        await poolShutdowns.get(cached.postgresClient.pool);
        if (!cached.postgresClient.pool.ended) {
          throw new Error("StripeSync pool has not finished shutting down");
        }
        stripeSync = undefined;
      }
      return initializeStripeSync();
    })().then(
      (sync) => {
        stripeSync = sync;
        stripeSyncInitialization = undefined;
        return sync;
      },
      (error) => {
        // A failed initialization must not poison later calls.
        stripeSyncInitialization = undefined;
        throw error;
      },
    );
  }
  return stripeSyncInitialization;
}

function trackPoolShutdown(pool: Pool): void {
  const endPool = pool.end.bind(pool);
  function end(): Promise<void>;
  function end(callback: () => void): void;
  function end(callback?: (error?: Error) => void): Promise<void> | void {
    // Preserve pg's duplicate-end behavior; the factory itself never ends pools.
    if (pool.ending) {
      if (callback) return endPool(callback);
      return endPool();
    }
    const shutdown = endPool();
    poolShutdowns.set(pool, shutdown);
    if (callback) {
      void shutdown.then(() => callback(), (error: Error) => callback(error));
      return;
    }
    return shutdown;
  }
  pool.end = end;
}

async function initializeStripeSync(): Promise<StripeSync> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  const { secretKey, webhookSecret } = await getStripeCredentials();

  if (!webhookSecret) {
    logger.warn(
      "STRIPE_WEBHOOK_SECRET (or Replit connector webhook_secret) is not set. " +
      "Webhook signature verification will fail — all incoming Stripe webhooks will return 400. " +
      "Set STRIPE_WEBHOOK_SECRET in the production environment secrets to fix this."
    );
  }

  const sync = new StripeSync({
    poolConfig: { connectionString: databaseUrl, ...DATABASE_POOL_OPTIONS },
    stripeSecretKey: secretKey,
    stripeWebhookSecret: webhookSecret ?? "",
  });
  // stripe-replit-sync 1.0.0 constructs this public pool synchronously, without
  // querying. Attach before returning the instance to any caller.
  attachPoolErrorHandler(sync.postgresClient.pool, "stripe_sync", (record) => {
    logger.error(record, "PostgreSQL idle connection removed");
  });
  // pg.Pool has no pool-level "end" event. Track completion of the actual
  // end() call, retaining both its promise and callback forms.
  trackPoolShutdown(sync.postgresClient.pool);
  return sync;
}
