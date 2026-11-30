import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEFAULT_CHROMIUM = "/repl/tools/bin/chromium";

export class BillingSmokeFailure extends Error {
  constructor(message, results) {
    super(message);
    this.name = "BillingSmokeFailure";
    this.results = results;
  }
}

function fail(message, results) {
  throw new BillingSmokeFailure(message, results);
}

function planCode(value) {
  return String(value ?? "").trim().toLowerCase().replaceAll(" ", "_");
}

function check(results, name, value) {
  results[name] = value === true;
  if (!value) fail(`${name} check failed`, results);
}

async function fetchJson(baseUrl, path, results, options = {}) {
  let response;
  try {
    response = await fetch(new URL(path, baseUrl), {
      ...options,
      headers: {
        accept: "application/json",
        ...(options.headers ?? {}),
      },
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    fail(`${path} request failed`, results);
  }

  results[`${options.method ?? "GET"} ${path}`] = response.status;
  let body = null;
  try {
    body = await response.json();
  } catch {
    // The status is retained in results; callers will fail the relevant check.
  }
  return { response, body };
}

function parseCookieHeader(cookieHeader) {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .map((part) => {
      const separator = part.indexOf("=");
      return separator > 0
        ? { name: part.slice(0, separator), value: part.slice(separator + 1) }
        : null;
    })
    .filter(Boolean);
}

function cdpRequest(baseUrl, path) {
  return new Promise((resolve, reject) => {
    const transport = baseUrl.protocol === "https:" ? httpsRequest : httpRequest;
    const request = transport(
      {
        hostname: baseUrl.hostname,
        port: baseUrl.port || (baseUrl.protocol === "https:" ? 443 : 80),
        path,
        method: "GET",
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => { text += chunk; });
        response.on("end", () => {
          try {
            resolve(JSON.parse(text));
          } catch {
            reject(new Error("browser control response was invalid"));
          }
        });
      },
    );
    request.on("error", () => reject(new Error("browser control request failed")));
    request.end();
  });
}

function cdpCall(socket, method, params = {}) {
  const id = ++cdpCall.nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("browser command timed out")), 15_000);
    const onMessage = (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message.id !== id) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      if (message.error) reject(new Error("browser command failed"));
      else resolve(message.result);
    };
    socket.addEventListener("message", onMessage);
    socket.send(JSON.stringify({ id, method, params }));
  });
}
cdpCall.nextId = 0;

async function waitForAccountPlan(baseUrl, userCookie, expectedPlan, chromium, results) {
  const profileDir = await mkdtemp(join(tmpdir(), "billing-smoke-"));
  const browserServer = createServer((request, response) => {
    response.writeHead(204);
    response.end();
  });
  browserServer.listen(0, "127.0.0.1");
  await once(browserServer, "listening");
  const browserPort = browserServer.address().port;
  await new Promise((resolve, reject) => browserServer.close((error) => error ? reject(error) : resolve()));
  const browser = spawn(chromium ?? DEFAULT_CHROMIUM, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    `--user-data-dir=${profileDir}`,
    `--remote-debugging-port=${browserPort}`,
    "about:blank",
  ], { stdio: "ignore" });

  let socket;
  try {
    let version;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      try {
        version = await cdpRequest(new URL(`http://127.0.0.1:${browserPort}`), "/json/version");
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
    if (!version?.webSocketDebuggerUrl) fail("browser did not start", results);

    const targets = await cdpRequest(new URL(`http://127.0.0.1:${browserPort}`), "/json");
    const page = targets.find((target) => target.type === "page");
    if (!page?.webSocketDebuggerUrl) fail("browser page target was unavailable", results);
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("browser websocket failed")), { once: true });
    });

    const cookies = parseCookieHeader(userCookie).map(({ name, value }) => ({
      name,
      value,
      url: baseUrl.href,
    }));
    await cdpCall(socket, "Network.enable");
    await cdpCall(socket, "Network.setCookies", { cookies });
    await cdpCall(socket, "Page.enable");
    await cdpCall(socket, "Page.navigate", { url: new URL("/account", baseUrl).href });

    const expectedLabel = expectedPlan.replaceAll("_", " ");
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const evaluation = await cdpCall(socket, "Runtime.evaluate", {
        expression: `document.querySelector('[data-testid="account-current-plan"]')?.textContent?.trim() ?? ""`,
        returnByValue: true,
      });
      const label = evaluation?.result?.value ?? "";
      if (label === expectedLabel) return true;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return false;
  } finally {
    socket?.close();
    browser.kill("SIGTERM");
    await Promise.race([
      once(browser, "exit"),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

export async function runBillingSmoke({
  baseUrl,
  email,
  expectedPlan,
  adminHeaders,
  userHeaders,
  userCookie,
  chromium,
}) {
  const results = {};
  try {
    const repair = await fetchJson(baseUrl, "/api/admin/sync-user-plan", results, {
      method: "POST",
      headers: { ...adminHeaders, "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    check(results, "repairOk", repair.response.status === 200);
    check(results, "localPointersAndSubscriptionMirrorVerified", repair.body?.localMirrorVerified === true);
    check(results, "repairedPlanMatches", repair.body?.plan === expectedPlan);

    const me = await fetchJson(baseUrl, "/api/auth/me", results, { headers: userHeaders });
    check(results, "authMeOk", me.response.status === 200);
    check(
      results,
      "authMeMatchesRepairedAccount",
      me.body?.id === repair.body?.userId &&
        String(me.body?.email ?? "").toLowerCase() === email.toLowerCase() &&
        planCode(me.body?.plan) === planCode(expectedPlan),
    );

    const balance = await fetchJson(baseUrl, "/api/credits/balance", results, { headers: userHeaders });
    check(results, "creditsOk", balance.response.status === 200);
    check(results, "creditsTierMatches", planCode(balance.body?.tier) === planCode(expectedPlan));

    const subscription = await fetchJson(baseUrl, "/api/stripe/subscription", results, { headers: userHeaders });
    check(results, "subscriptionMirrorOk", subscription.response.status === 200);
    const mirror = subscription.body?.subscription;
    check(
      results,
      "subscriptionMirrorMatches",
      subscription.body?.plan === "subscribed" &&
        (mirror?.status === "active" || mirror?.status === "trialing") &&
        planCode(mirror?.metadata?.planName) === planCode(expectedPlan),
    );

    const accountPage = await fetch(baseUrl, {
      headers: userHeaders,
      signal: AbortSignal.timeout(30_000),
    });
    results["GET /account"] = accountPage.status;
    check(results, "accountPageShellOk", accountPage.ok);
    check(results, "accountPlanMatches", await waitForAccountPlan(
      baseUrl,
      userCookie,
      expectedPlan,
      chromium,
      results,
    ));

    results.passed = true;
    return results;
  } catch (error) {
    if (error instanceof BillingSmokeFailure) throw error;
    throw new BillingSmokeFailure(error instanceof Error ? error.message : String(error), results);
  }
}