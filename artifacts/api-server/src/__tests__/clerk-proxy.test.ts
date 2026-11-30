import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const proxyState = vi.hoisted(() => ({
  options: undefined as {
    on?: {
      proxyRes?: (
        proxyRes: IncomingMessage,
        req: IncomingMessage,
        res: ServerResponse,
      ) => void;
    };
  } | undefined,
}));

vi.mock("httpxy", () => ({
  createProxyServer: vi.fn(() => {
    proxyState.options = { on: {} };
    return {
      on: vi.fn((event, handler) => {
        Object.assign(proxyState.options!.on!, { [event]: handler });
      }),
      web: vi.fn(() => Promise.resolve()),
    };
  }),
}));

import { clerkProxyMiddleware } from "../middlewares/clerkProxyMiddleware";

function createProxyResponse(
  headers: IncomingMessage["headers"],
  statusCode: number,
) {
  const proxyRes = new EventEmitter() as IncomingMessage;
  proxyRes.headers = headers;
  proxyRes.statusCode = statusCode;
  proxyRes.pipe = vi.fn();
  return proxyRes;
}

function createRequest(method = "GET") {
  return {
    method,
    headers: {},
  } as IncomingMessage;
}

function createResponse() {
  return {
    headersSent: false,
    writeHead: vi.fn(function (this: { headersSent: boolean }) {
      this.headersSent = true;
    }),
    end: vi.fn(),
    destroy: vi.fn(),
  } as unknown as ServerResponse & {
    writeHead: ReturnType<typeof vi.fn>;
    end: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
}

function getProxyResponseHandler() {
  clerkProxyMiddleware();
  const handler = proxyState.options?.on?.proxyRes;
  if (!handler) {
    throw new Error("clerkProxyMiddleware did not configure proxyRes");
  }
  return handler;
}

describe("Clerk proxy response handling", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLERK_SECRET_KEY", "test-clerk-secret");
    proxyState.options = undefined;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("buffers dynamic responses and resends them with their exact body length", () => {
    const proxyRes = createProxyResponse(
      {
        "content-type": "application/json",
        "content-encoding": "gzip",
      },
      200,
    );
    const res = createResponse();
    const body = Buffer.from('{"session":"active"}');

    getProxyResponseHandler()(proxyRes, createRequest(), res);
    proxyRes.emit("data", body.subarray(0, 10));
    proxyRes.emit("data", body.subarray(10));
    proxyRes.emit("end");

    expect(res.writeHead).toHaveBeenCalledWith(
      200,
      expect.objectContaining({
        "content-type": "application/json",
        "content-encoding": "gzip",
        "content-length": String(body.length),
      }),
    );
    expect(res.end).toHaveBeenCalledWith(body);
    expect(proxyRes.pipe).not.toHaveBeenCalled();
  });

  it("streams responses that already have a length without changing their status or headers", () => {
    const proxyRes = createProxyResponse(
      {
        "content-type": "application/json",
        "content-length": "2",
      },
      201,
    );
    const res = createResponse();

    getProxyResponseHandler()(proxyRes, createRequest(), res);

    expect(res.writeHead).toHaveBeenCalledWith(
      201,
      expect.objectContaining({
        "content-type": "application/json",
        "content-length": "2",
      }),
    );
    expect(proxyRes.pipe).toHaveBeenCalledWith(res);
    expect(res.end).not.toHaveBeenCalled();
  });

  it("streams bodyless responses without adding a Content-Length header", () => {
    const proxyRes = createProxyResponse({}, 204);
    const res = createResponse();

    getProxyResponseHandler()(proxyRes, createRequest(), res);

    expect(res.writeHead).toHaveBeenCalledWith(204, {});
    expect(proxyRes.pipe).toHaveBeenCalledWith(res);
    expect(res.end).not.toHaveBeenCalled();
  });
});