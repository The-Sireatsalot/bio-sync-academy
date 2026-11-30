/**
 * Guarded, read-only production smoke check for the shared MAIA session cookie.
 *
 * Pass a Set-Cookie header captured from a test-safe authenticated session on
 * the published app. Chromium then uses that cookie for both /dashboard and
 * /api/auth/me, which exercises the browser and deployment proxy rather than
 * only Express's in-process cookie serializer.
 */

import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { pathToFileURL } from "node:url";

const DEFAULT_CHROMIUM = "/repl/tools/bin/chromium";
export const ACK = "published-maia-cookie-scope";
export const COOKIE_SCOPE_FAILURE =
  "MAIA cookie scope smoke failed: the published dashboard/API session was not accepted";

export class MaiaCookieSmokeFailure extends Error {
  constructor(message, results = {}) {
    super(message);
    this.name = "MaiaCookieSmokeFailure";
    this.results = results;
  }
}

function fail(message, results) {
  throw new MaiaCookieSmokeFailure(message, results);
}

function required(name, env = process.env) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`missing ${name}`);
  return value;
}

export function validateProductionUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("MAIA_COOKIE_SMOKE_BASE_URL must be a valid URL");
  }
  if (url.protocol !== "https:") {
    throw new Error("MAIA_COOKIE_SMOKE_BASE_URL must use https");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".replit.dev") ||
    hostname.endsWith(".repl.co")
  ) {
    throw new Error("refusing to run against a local or development host");
  }
  return url;
}

export function assertProductionAcknowledgement(value = process.env.MAIA_COOKIE_SMOKE_CONFIRM) {
  if (value !== ACK) {
    throw new Error(`set MAIA_COOKIE_SMOKE_CONFIRM=${ACK} to authorize the published smoke check`);
  }
}

function splitSetCookie(raw) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Parse one Set-Cookie line without treating attributes as request-cookie
 * values. The input must retain the server-emitted Path attribute so this
 * check cannot accidentally bless a cookie that was manually scoped by the
 * smoke runner.
 */
export function parseSessionSetCookie(raw) {
  const lines = splitSetCookie(raw);
  if (lines.length !== 1) {
    throw new Error("MAIA_COOKIE_SMOKE_SET_COOKIE must contain exactly one Set-Cookie header");
  }

  const parts = lines[0].split(";").map((part) => part.trim()).filter(Boolean);
  const separator = parts[0]?.indexOf("=");
  const name = separator > 0 ? parts[0].slice(0, separator).trim() : "";
  const value = separator > 0 ? parts[0].slice(separator + 1).trim() : "";
  if (!name || !value) {
    throw new Error("MAIA_COOKIE_SMOKE_SET_COOKIE must contain a named session cookie");
  }

  const attributes = new Map();
  for (const part of parts.slice(1)) {
    const equals = part.indexOf("=");
    const key = (equals === -1 ? part : part.slice(0, equals)).trim().toLowerCase();
    const attributeValue = equals === -1 ? true : part.slice(equals + 1).trim();
    attributes.set(key, attributeValue);
  }

  if (attributes.get("path") !== "/") {
    throw new Error(
      "published session cookie is not scoped to Path=/; capture the server Set-Cookie header again",
    );
  }

  const cookie = {
    name,
    value,
    path: "/",
    secure: attributes.has("secure"),
  };
  if (typeof attributes.get("domain") === "string") cookie.domain = attributes.get("domain");
  if (typeof attributes.get("expires") === "string") cookie.expires = Date.parse(attributes.get("expires")) / 1000;
  if (typeof attributes.get("max-age") === "string") cookie.expires = Math.floor(Date.now() / 1000) + Number(attributes.get("max-age"));
  if (attributes.has("httponly")) cookie.httpOnly = true;
  if (attributes.has("samesite")) {
    const sameSite = String(attributes.get("samesite")).toLowerCase();
    if (sameSite === "lax" || sameSite === "strict" || sameSite === "none") cookie.sameSite = sameSite;
  }
  return cookie;
}

function cdpRequest(baseUrl, path) {
  return new Promise((resolve, reject) => {
    const transport = baseUrl.protocol === "https:" ? httpsRequest : httpRequest;
    const request = transport(
      {
        hostname: baseUrl.hostname,
        port: baseUrl.port || 443,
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
      if (message.error) reject(new Error(`browser command failed: ${method}`));
      else resolve(message.result);
    };
    socket.addEventListener("message", onMessage);
    socket.send(JSON.stringify({ id, method, params }));
  });
}
cdpCall.nextId = 0;

async function evaluate(socket, expression) {
  const result = await cdpCall(socket, "Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  return result?.result?.value;
}

async function waitForBrowser(baseUrl, cookie, chromium, results) {
  const profileDir = await mkdtemp(join(tmpdir(), "maia-cookie-smoke-"));
  const browserServer = createServer((_request, response) => {
    response.writeHead(204);
    response.end();
  });
  browserServer.listen(0, "127.0.0.1");
  await once(browserServer, "listening");
  const browserPort = browserServer.address().port;
  await new Promise((resolve, reject) =>
    browserServer.close((error) => error ? reject(error) : resolve()),
  );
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

    await cdpCall(socket, "Network.enable");
    const browserCookie = {
      ...cookie,
      ...(cookie.sameSite
        ? { sameSite: cookie.sameSite[0].toUpperCase() + cookie.sameSite.slice(1) }
        : {}),
    };
    await cdpCall(socket, "Network.setCookies", {
      cookies: [{ ...browserCookie, url: baseUrl.href }],
    });

    const stored = await cdpCall(socket, "Network.getAllCookies");
    const storedCookie = stored.cookies?.find((candidate) => candidate.name === cookie.name);
    results.browserCookiePath = storedCookie?.path ?? null;
    if (storedCookie?.path !== "/") {
      fail(
        "published session cookie was not accepted with Path=/ by the browser",
        results,
      );
    }

    await cdpCall(socket, "Page.enable");
    await cdpCall(socket, "Page.navigate", {
      url: new URL("/dashboard", baseUrl).href,
    });

    let authResponse;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const route = await evaluate(socket, "location.pathname");
      if (route === "/sign-in" || route === "/sign-up") {
        fail(
          "published dashboard redirected the authenticated session to sign-in; the cookie was not accepted on the dashboard URL",
          results,
        );
      }
      if (route === "/dashboard") {
        authResponse = await evaluate(socket, `fetch(${JSON.stringify(new URL("/api/auth/me", baseUrl).href)}, { credentials: "include" }).then(async (response) => ({ status: response.status, body: await response.text() }))`);
        if (authResponse?.status === 200) break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    results.dashboardPath = await evaluate(socket, "location.pathname");
    results.apiAuthMeStatus = authResponse?.status ?? null;
    if (results.dashboardPath !== "/dashboard") {
      fail("published authenticated dashboard did not remain at /dashboard", results);
    }
    if (results.apiAuthMeStatus !== 200) {
      fail(
        "published /api/auth/me rejected the cookie after the dashboard navigation",
        results,
      );
    }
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

export async function main(env = process.env) {
  assertProductionAcknowledgement(env.MAIA_COOKIE_SMOKE_CONFIRM);
  const baseUrl = validateProductionUrl(required("MAIA_COOKIE_SMOKE_BASE_URL", env));
  const cookie = parseSessionSetCookie(required("MAIA_COOKIE_SMOKE_SET_COOKIE", env));
  const results = {
    baseUrl: baseUrl.origin,
    sessionCookieName: cookie.name,
    sessionCookiePath: cookie.path,
  };

  try {
    await waitForBrowser(baseUrl, cookie, env.MAIA_COOKIE_SMOKE_CHROMIUM, results);
    results.passed = true;
    return results;
  } catch (error) {
    if (error instanceof MaiaCookieSmokeFailure) throw error;
    throw new MaiaCookieSmokeFailure(
      `${COOKIE_SCOPE_FAILURE}: ${error instanceof Error ? error.message : String(error)}`,
      results,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await main()));
  } catch (error) {
    console.error(JSON.stringify({
      ...((error && typeof error === "object" && "results" in error) ? error.results : {}),
      passed: false,
      failure: true,
      error: error instanceof Error ? error.message : String(error),
    }));
    process.exitCode = 1;
  }
}