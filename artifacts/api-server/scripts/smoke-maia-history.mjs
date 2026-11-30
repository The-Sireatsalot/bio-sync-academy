/**
 * Browser smoke check for account-backed MAIA history.
 *
 * The browser is seeded with a real Clerk session cookie, then the smoke check
 * sends a message through the MAIA page, reloads that page, and verifies the
 * same conversation and transcript are restored. It intentionally does not
 * accept or create a bearer token.
 *
 * Required environment:
 *   MAIA_SMOKE_BASE_URL       Published app URL
 *   MAIA_SMOKE_USER_COOKIE    Cookie header from the published Clerk session
 *   MAIA_SMOKE_CONFIRM        "maia-history" to authorize the message send
 *
 * Optional environment:
 *   MAIA_SMOKE_CHROMIUM       Chromium executable path
 *   MAIA_SMOKE_MESSAGE        Exact message to send instead of a unique default
 */

import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { pathToFileURL } from "node:url";

const DEFAULT_CHROMIUM = "/repl/tools/bin/chromium";
const CONFIRMATION = "maia-history";
const CLERK_COOKIE_ENV = "MAIA_SMOKE_USER_COOKIE";
const BASE_URL_ENV = "MAIA_SMOKE_BASE_URL";

class MaiaHistorySmokeFailure extends Error {
  constructor(message, results) {
    super(message);
    this.name = "MaiaHistorySmokeFailure";
    this.results = results;
  }
}

function fail(message, results = {}) {
  throw new MaiaHistorySmokeFailure(message, results);
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) fail(`missing ${name}`);
  return value;
}

export function validateBaseUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(`${BASE_URL_ENV} must be a valid URL`);
  }
  if (url.protocol !== "https:") {
    fail(`${BASE_URL_ENV} must use https`);
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    hostname === "localhost"
    || hostname === "127.0.0.1"
    || hostname === "::1"
    || hostname.endsWith(".replit.dev")
    || hostname.endsWith(".repl.co")
  ) {
    fail(`${BASE_URL_ENV} must point to the published Clerk instance, not a local or development host`);
  }
  return url;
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

async function evaluate(socket, expression) {
  const result = await cdpCall(socket, "Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result?.exceptionDetails) throw new Error("browser page evaluation failed");
  return result?.result?.value;
}

async function waitFor(socket, expression, predicate, label, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await evaluate(socket, expression);
    if (predicate(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  fail(`${label} timed out`);
}

async function launchBrowser(baseUrl, cookieHeader, chromiumPath) {
  const profileDir = await mkdtemp(join(tmpdir(), "maia-history-smoke-"));
  const browserServer = createServer((_request, response) => {
    response.writeHead(204);
    response.end();
  });
  browserServer.listen(0, "127.0.0.1");
  await once(browserServer, "listening");
  const browserPort = browserServer.address().port;
  await new Promise((resolve, reject) => browserServer.close((error) => error ? reject(error) : resolve()));

  const browser = spawn(chromiumPath || DEFAULT_CHROMIUM, [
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
    if (!version?.webSocketDebuggerUrl) throw new Error("browser did not start");

    const targets = await cdpRequest(new URL(`http://127.0.0.1:${browserPort}`), "/json");
    const page = targets.find((target) => target.type === "page");
    if (!page?.webSocketDebuggerUrl) throw new Error("browser page target was unavailable");

    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("browser websocket failed")), { once: true });
    });

    await cdpCall(socket, "Network.enable");
    await cdpCall(socket, "Network.setCookies", {
      cookies: parseCookieHeader(cookieHeader).map(({ name, value }) => ({
        name,
        value,
        url: baseUrl.href,
      })),
    });
    await cdpCall(socket, "Page.enable");
    return { browser, profileDir, socket };
  } catch (error) {
    socket?.close();
    browser.kill("SIGTERM");
    await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    throw error;
  }
}

async function closeBrowser({ browser, profileDir, socket }) {
  socket?.close();
  browser.kill("SIGTERM");
  await Promise.race([
    once(browser, "exit"),
    new Promise((resolve) => setTimeout(resolve, 2_000)),
  ]);
  await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

export async function runMaiaHistorySmoke({
  baseUrl,
  userCookie,
  chromium,
  message = `MAIA history smoke ${new Date().toISOString()} — explain how to assess pain`,
}) {
  const results = {};
  const browserSession = await launchBrowser(baseUrl, userCookie, chromium);
  const { browser, profileDir, socket } = browserSession;
  const apiResponses = [];
  let authorizationHeaderSeen = false;

  // Node's WebSocket event object exposes CDP event payloads on `data`, while
  // the browser-compatible `detail` shape is used by some WebSocket shims.
  const networkMessageListener = (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    if (payload.method === "Network.requestWillBeSent") {
      const url = payload.params?.request?.url ?? "";
      const headers = payload.params?.request?.headers ?? {};
      if (url.includes("/api/") && Object.keys(headers).some((name) => name.toLowerCase() === "authorization")) {
        authorizationHeaderSeen = true;
      }
    }
    if (payload.method === "Network.responseReceived") {
      const response = payload.params?.response;
      if (response?.url?.includes("/api/")) apiResponses.push({
        url: response.url,
        status: response.status,
      });
    }
  };
  socket.addEventListener("message", networkMessageListener);

  try {
    const pageUrl = new URL("/maia", baseUrl);
    await cdpCall(socket, "Page.navigate", { url: pageUrl.href });
    await waitFor(
      socket,
      "document.readyState",
      (value) => value === "complete" || value === "interactive",
      "MAIA page load",
    );

    const hasDevToken = await evaluate(socket, "localStorage.getItem('bsa_dev_token')");
    if (hasDevToken !== null) fail("browser profile unexpectedly contains a development bearer token", results);

    const messageLiteral = JSON.stringify(message);
    const messagePrefixLiteral = JSON.stringify(message.slice(0, 40));
    await waitFor(
      socket,
      `document.querySelector('textarea') !== null`,
      (value) => value === true,
      "MAIA composer",
    );
    await evaluate(socket, `(() => {
      const textarea = document.querySelector('textarea');
      if (!textarea) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, ${messageLiteral});
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.focus();
      return true;
    })()`);
    await evaluate(socket, `document.querySelector('textarea')?.closest('.relative')?.querySelector('button')?.click()`);

    const messageStateExpression = `(() => ({
      user: [...document.querySelectorAll('[data-testid="maia-message-user"]')]
        .some((element) => element.textContent?.includes(${messageLiteral})),
      assistant: [...document.querySelectorAll('[data-testid="maia-message-assistant"]')]
        .some((element) => (element.textContent ?? '').trim().length > 0),
    }))()`;
    await waitFor(
      socket,
      messageStateExpression,
      (value) => value?.user === true && value?.assistant === true,
      "MAIA response",
    );

    const conversation = await waitFor(
      socket,
      `(() => {
        const items = [...document.querySelectorAll('[data-testid="maia-conversation-item"]')];
        const item = items.find((element) => element.textContent?.includes(${messagePrefixLiteral}));
        return item ? {
          id: item.getAttribute('data-conversation-id'),
          title: item.querySelector('p')?.textContent?.trim() ?? '',
        } : null;
      })()`,
      (value) => typeof value?.id === "string" && value.id.length > 0,
      "saved MAIA conversation",
    );
    results.conversationId = conversation.id;
    results.conversationTitle = conversation.title;
    results.messageSent = true;
    results.historyVisibleBeforeReload = true;

    const responseCountBeforeReload = apiResponses.length;
    await cdpCall(socket, "Page.reload", { ignoreCache: true });
    await waitFor(
      socket,
      `(() => {
        const item = document.querySelector('[data-testid="maia-conversation-item"][data-conversation-id="${conversation.id}"]');
        const user = [...document.querySelectorAll('[data-testid="maia-message-user"]')]
          .some((element) => element.textContent?.includes(${messageLiteral}));
        const assistant = [...document.querySelectorAll('[data-testid="maia-message-assistant"]')]
          .some((element) => (element.textContent ?? '').trim().length > 0);
        const authError = [...document.querySelectorAll('[role="alert"]')]
          .some((element) => /authentication|required|session could not be verified|sign in/i.test(element.textContent ?? ''));
        return { item: Boolean(item), user, assistant, authError };
      })()`,
      (value) => value?.item === true
        && value?.user === true
        && value?.assistant === true
        && value?.authError === false,
      "MAIA history after reload",
    );
    results.historyVisibleAfterReload = true;
    results.transcriptVisibleAfterReload = true;
    results.authenticationErrorAfterReload = false;
    results.clerkCookieOnly = !authorizationHeaderSeen;
    results.api401Responses = apiResponses
      .slice(responseCountBeforeReload)
      .filter((response) => response.status === 401);
    if (authorizationHeaderSeen) fail("MAIA browser requests used an Authorization header", results);
    if (results.api401Responses.length > 0) fail("MAIA browser requests returned 401 after Clerk refresh", results);

    results.passed = true;
    return results;
  } finally {
    socket.removeEventListener("message", networkMessageListener);
    await closeBrowser({ browser, profileDir, socket });
  }
}

export async function main() {
  if (process.env.MAIA_SMOKE_CONFIRM !== CONFIRMATION) {
    fail(`set MAIA_SMOKE_CONFIRM=${CONFIRMATION} to authorize the MAIA message send`);
  }
  const baseUrl = validateBaseUrl(required(BASE_URL_ENV));
  const userCookie = required(CLERK_COOKIE_ENV);
  if (userCookie.includes("Bearer ") || userCookie.includes("authorization")) {
    fail(`${CLERK_COOKIE_ENV} must contain cookies only, not a bearer token`);
  }

  return runMaiaHistorySmoke({
    baseUrl,
    userCookie,
    chromium: process.env.MAIA_SMOKE_CHROMIUM,
    message: process.env.MAIA_SMOKE_MESSAGE?.trim() || undefined,
  });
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