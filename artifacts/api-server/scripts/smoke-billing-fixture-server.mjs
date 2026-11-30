import { createServer } from "node:http";

const LOOPBACK_HOST = "127.0.0.1";

const seed = {
  user: {
    id: "fixture-billing-user",
    name: "Billing Smoke Student",
    email: "billing-smoke-student@biosync.test",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
  },
  activeSubscription: {
    id: "fixture-billing-subscription",
    customer: "fixture-billing-customer",
    status: "active",
    metadata: { planName: "Pro" },
  },
  credits: {
    freeBalance: 45,
    paidBalance: 450,
  },
};

const sessions = {
  admin: "fixture-admin-session",
  user: "fixture-user-session",
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function parseCookies(request) {
  return Object.fromEntries(
    String(request.headers.cookie ?? "")
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separator = part.indexOf("=");
        return separator > 0 ? [part.slice(0, separator), part.slice(separator + 1)] : null;
      })
      .filter(Boolean),
  );
}

function isAdmin(request) {
  return request.headers.authorization === `Bearer ${sessions.admin}` ||
    parseCookies(request).billing_fixture_admin === sessions.admin;
}

function isUser(request) {
  return request.headers.authorization === `Bearer ${sessions.user}` ||
    parseCookies(request).billing_fixture_session === sessions.user;
}

function send(response, status, body, contentType = "application/json") {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store",
  });
  response.end(typeof body === "string" ? body : JSON.stringify(body));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    return null;
  }
}

function accountPage() {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Bio-Sync Academy Account</title></head>
  <body>
    <main>
      <h1>Account</h1>
      <div data-testid="account-current-plan">Loading</div>
    </main>
    <script>
      fetch("/api/auth/me", { credentials: "include" })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error("auth")))
        .then((user) => {
          document.querySelector("[data-testid=account-current-plan]").textContent =
            ({ free: "Free", pro: "Pro", pro_plus: "Pro Plus", max: "Max" })[user.plan] || user.plan;
        })
        .catch(() => {
          document.querySelector("[data-testid=account-current-plan]").textContent = "Unavailable";
        });
    </script>
  </body>
</html>`;
}

export function createBillingFixtureServer() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("billing fixture server cannot run in production");
  }

  const state = {
    user: clone(seed.user),
    activeSubscription: clone(seed.activeSubscription),
    mirror: null,
    plan: "Free",
    credits: clone(seed.credits),
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://billing-fixture.invalid");

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/account")) {
      if (!isUser(request)) {
        send(response, 401, "Not authenticated", "text/plain; charset=utf-8");
        return;
      }
      send(response, 200, accountPage(), "text/html; charset=utf-8");
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/admin/sync-user-plan") {
      if (!isAdmin(request)) {
        send(response, 403, { error: "Forbidden" });
        return;
      }
      const body = await readJson(request);
      if (!body || body.email !== state.user.email) {
        send(response, 404, { error: "No fixture user found with that email" });
        return;
      }

      state.user.stripeCustomerId = state.activeSubscription.customer;
      state.user.stripeSubscriptionId = state.activeSubscription.id;
      state.mirror = clone(state.activeSubscription);
      state.plan = state.mirror.metadata.planName;

      send(response, 200, {
        userId: state.user.id,
        email: state.user.email,
        plan: state.plan,
        subscriptionId: state.mirror.id,
        localMirrorVerified:
          state.user.stripeCustomerId === state.mirror.customer &&
          state.user.stripeSubscriptionId === state.mirror.id &&
          state.mirror.status === "active" &&
          state.mirror.metadata.planName === state.plan,
        creditsGranted: state.credits.paidBalance,
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/auth/me") {
      if (!isUser(request)) {
        send(response, 401, { error: "Not authenticated" });
        return;
      }
      send(response, 200, {
        id: state.user.id,
        name: state.user.name,
        email: state.user.email,
        plan: state.plan.toLowerCase().replaceAll(" ", "_"),
        avatar: null,
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/credits/balance") {
      if (!isUser(request)) {
        send(response, 401, { error: "Unauthorized" });
        return;
      }
      send(response, 200, {
        ...state.credits,
        total: state.credits.freeBalance + state.credits.paidBalance,
        tier: state.plan,
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/stripe/subscription") {
      if (!isUser(request)) {
        send(response, 401, { error: "Unauthorized" });
        return;
      }
      send(response, 200, {
        subscription: state.mirror,
        plan: state.mirror ? "subscribed" : "free",
        tierExpiresAt: null,
      });
      return;
    }

    send(response, 404, { error: "Not found" });
  });

  return {
    seed: clone(seed),
    sessions: clone(sessions),
    cookies: {
      user: `billing_fixture_session=${sessions.user}`,
      admin: `billing_fixture_admin=${sessions.admin}`,
    },
    start() {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, LOOPBACK_HOST, () => {
          const address = server.address();
          if (!address || typeof address === "string") {
            reject(new Error("billing fixture did not receive a loopback port"));
            return;
          }
          resolve(new URL(`http://${LOOPBACK_HOST}:${address.port}/`));
        });
      });
    },
    stop() {
      if (!server.listening) return Promise.resolve();
      return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    },
  };
}