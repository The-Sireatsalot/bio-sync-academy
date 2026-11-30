import { afterEach, describe, expect, it, vi } from "vitest";
import { OPENAI_TEXT_MODEL, parseStructuredJson } from "../lib/aiProvider";
import { createRecraftClient } from "@workspace/integrations-openai-ai-server/recraft";

describe("shared AI provider adapters", () => {
  const originalRecraftToken = process.env.RECRAFT_API_TOKEN;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalRecraftToken === undefined) delete process.env.RECRAFT_API_TOKEN;
    else process.env.RECRAFT_API_TOKEN = originalRecraftToken;
  });

  it("uses the requested Replit-managed OpenAI model identifier", () => {
    expect(OPENAI_TEXT_MODEL).toBe("gpt-5.6-luna");
  });

  it("accepts plain, fenced, and reasoning-prefixed JSON", () => {
    expect(parseStructuredJson<{ value: number }>('{ "value": 1 }')).toEqual({ value: 1 });
    expect(parseStructuredJson<{ value: number }>("```json\n{\"value\":2}\n```")).toEqual({ value: 2 });
    expect(parseStructuredJson<{ value: number }>("I considered the request.\n{\"value\":3}")).toEqual({ value: 3 });
  });

  it("rejects malformed structured output instead of weakening validation", () => {
    expect(() => parseStructuredJson("not JSON")).toThrow("malformed structured output");
  });

  it("maps Recraft's raster URL response to server-side base64", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: [{ url: "https://cdn.recraft.example/illustration.png" }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { "content-type": "image/png" },
      }));
    vi.stubGlobal("fetch", fetchMock);
    process.env.RECRAFT_API_TOKEN = "test-token";

    const client = createRecraftClient();
    const result = await client!.images.generate({
      model: "recraftv4_1",
      prompt: "a nursing illustration",
      size: "1024x1024",
    });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toMatchObject({
      model: "recraftv4_1",
      size: "1024x1024",
    });
    expect(result.data?.[0]?.b64_json).toBe("iVBORw==");
  });

  it("normalizes Recraft failures and preserves cancellation", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("provider down", { status: 503 }),
    ));
    process.env.RECRAFT_API_TOKEN = "test-token";
    const failing = createRecraftClient()!;
    await expect(failing.images.generate({
      model: "recraftv4_1",
      prompt: "prompt",
      size: "1024x1024",
    })).rejects.toThrow("status 503");

    const controller = new AbortController();
    const abortError = new DOMException("Aborted", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockImplementation((_url: string, options: { signal?: AbortSignal }) => {
      expect(options.signal).toBe(controller.signal);
      return Promise.reject(abortError);
    }));
    const cancellable = createRecraftClient()!;
    await expect(cancellable.images.generate({
      model: "recraftv4_1",
      prompt: "prompt",
      size: "1024x1024",
    }, { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
});