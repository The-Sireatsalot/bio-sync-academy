import { createServer, type RequestListener, type Server } from "node:http";
import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upstream = vi.hoisted(() => ({ target: "" }));
vi.mock("httpxy", async (importOriginal) => {
  const actual = await importOriginal<typeof import("httpxy")>();
  return {
    ...actual,
    createProxyServer: (options: Parameters<typeof actual.createProxyServer>[0]) =>
      actual.createProxyServer({ ...options, target: upstream.target }),
  };
});

import { CLERK_PROXY_PATH, clerkProxyMiddleware } from "../middlewares/clerkProxyMiddleware";

describe("Clerk proxy transport", () => {
  let server: Server;

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLERK_SECRET_KEY", "fixture-secret");
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => error ? reject(error) : resolve()),
      );
    }
  });

  async function serve(handler: RequestListener) {
    server = createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No fixture port");
    upstream.target = `http://127.0.0.1:${address.port}`;
    const app = express();
    app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
    return app;
  }

  it("preserves mounted paths, query, POST body, auth headers and cookies", async () => {
    let received: Record<string, unknown> = {};
    const app = await serve((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        received = { url: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() };
        res.writeHead(201, { "content-type": "application/json", "set-cookie": ["session=fixture; Secure; HttpOnly"] });
        res.write('{"ok":');
        res.end("true}");
      });
    });
    const response = await request(app)
      .post(`${CLERK_PROXY_PATH}/v1/client?test=1`)
      .set("x-forwarded-host", "academy.example, internal.example")
      .set("x-forwarded-proto", "https")
      .set("x-forwarded-for", "192.0.2.1, 192.0.2.2")
      .set("cookie", "client=fixture")
      .send({ value: "fixture" })
      .expect(201);
    expect(received).toMatchObject({
      url: "/v1/client?test=1",
      method: "POST",
      body: '{"value":"fixture"}',
      headers: {
        "clerk-proxy-url": `https://academy.example${CLERK_PROXY_PATH}`,
        "clerk-secret-key": "fixture-secret",
        "x-forwarded-for": "192.0.2.1",
        cookie: "client=fixture",
      },
    });
    expect(response.body).toEqual({ ok: true });
    expect(response.headers["content-length"]).toBe("11");
    expect(response.headers["transfer-encoding"]).toBeUndefined();
    expect(response.headers["set-cookie"]).toEqual(["session=fixture; Secure; HttpOnly"]);
  });

  it("returns a non-chunked 502 when the upstream connection fails", async () => {
    const app = await serve((_req, res) => res.end());
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const response = await request(app).get(`${CLERK_PROXY_PATH}/v1/environment`).expect(502);
    expect(response.headers["content-length"]).toBe("0");
    expect(response.headers["transfer-encoding"]).toBeUndefined();
  });

  it("leaves development requests to the next handler", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const app = express();
    app.use(CLERK_PROXY_PATH, clerkProxyMiddleware(), (_req, res) => res.status(204).end());
    await request(app).get(`${CLERK_PROXY_PATH}/v1/client`).expect(204);
  });
});