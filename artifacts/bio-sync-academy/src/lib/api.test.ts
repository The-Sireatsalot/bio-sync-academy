import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("web API authentication", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("uses Clerk's session cookie without adding a bearer token", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ id: "user-1" }));

    await expect(api.auth.me()).resolves.toEqual({ id: "user-1" });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1]?.credentials).toBe("include");
    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty("Authorization");
  });

  it("includes browser credentials on representative dashboard requests", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ totalReviewed: 4 }));

    await expect(api.dashboard.stats()).resolves.toEqual({ totalReviewed: 4 });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1]?.credentials).toBe("include");
    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty("Authorization");
  });

  it("surfaces a rejected Clerk cookie without a token retry", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ error: "unauthorized" }, 401));

    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("recognizes a newly switched Clerk account from the server response", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ id: "regular-user" }))
      .mockResolvedValueOnce(jsonResponse({ id: "admin-user" }));

    await expect(api.auth.me()).resolves.toMatchObject({ id: "regular-user" });
    await expect(api.auth.me()).resolves.toMatchObject({ id: "admin-user" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, options] of fetchMock.mock.calls) {
      expect(options?.credentials).toBe("include");
      expect(options?.headers).not.toHaveProperty("Authorization");
    }
  });

  it("keeps the development-only bearer token for Canvas login", async () => {
    localStorage.setItem("bsa_dev_token", "dev-token");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ files: [] }));

    await expect(api.files.upload([new File(["notes"], "notes.txt")])).resolves.toEqual({ files: [] });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Bearer dev-token",
    });
  });

  it("can clear a development identity before switching Clerk accounts", async () => {
    localStorage.setItem("bsa_dev_token", "old-dev-token");

    api.auth.clearLocalSession();

    expect(localStorage.getItem("bsa_dev_token")).toBeNull();
  });

  it("includes browser credentials on every authenticated MAIA request", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => jsonResponse({
        conversations: [],
        conversation: {},
        messages: [],
        ok: true,
      }));

    await api.maia.chat({ message: "How do I assess pain?" });
    await api.maia.illustration({ prompt: "Show a heart anatomy diagram." });
    await api.maia.conversations();
    await api.maia.conversation("conversation/1");
    await api.maia.createConversation({ studyMode: false });
    await api.maia.renameConversation("conversation/1", "Pain assessment");
    await api.maia.updateConversationSettings("conversation/1", { studyMode: true });
    await api.maia.deleteConversation("conversation/1");

    expect(fetchMock).toHaveBeenCalledTimes(8);
    for (const [, options] of fetchMock.mock.calls) {
      expect(options?.credentials).toBe("include");
      expect(options?.headers).not.toHaveProperty("Authorization");
    }
  });
});