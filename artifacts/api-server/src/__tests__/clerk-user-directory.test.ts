import { beforeEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    pages: [] as Array<{ data: any[]; totalCount: number }>,
    upserted: [] as Array<{ id: string; email: string | null; createdAt?: Date }>,
    failUserId: null as string | null,
  },
}));

vi.mock("@clerk/express", () => ({
  clerkClient: {
    users: {
      getUser: vi.fn().mockResolvedValue({
        id: "user-login",
        emailAddresses: [{ emailAddress: "login@example.com" }],
        primaryEmailAddress: { emailAddress: "login@example.com" },
        createdAt: Date.parse("2026-01-01T00:00:00.000Z"),
      }),
      getUserList: vi.fn().mockImplementation(async ({ offset }: { offset: number }) => {
        return state.pages[offset / 100] ?? { data: [], totalCount: 0 };
      }),
    },
  },
}));

vi.mock("../stripe/storage", () => ({
  storage: {
    upsertUser: vi.fn().mockImplementation(async (id: string, email: string | null, createdAt?: Date) => {
      if (id === state.failUserId) throw new Error("database temporarily unavailable");
      state.upserted.push({ id, email, createdAt });
    }),
  },
}));

import { clerkClient } from "@clerk/express";
import {
  getClerkDirectorySyncHealth,
  reconcileClerkUser,
  runClerkDirectoryBackfill,
} from "../lib/clerkUserDirectory";

function clerkUser(id: string) {
  return {
    id,
    emailAddresses: [{ emailAddress: `${id}@example.com` }],
    primaryEmailAddress: { emailAddress: `${id}@example.com` },
    createdAt: Date.parse("2026-02-03T04:05:06.000Z"),
  };
}

describe("Clerk user directory reconciliation", () => {
  beforeEach(() => {
    state.pages = [];
    state.upserted = [];
    state.failUserId = null;
    vi.clearAllMocks();
  });

  it("repairs the local row from the current Clerk identity on login", async () => {
    await reconcileClerkUser("user-login");

    expect(state.upserted).toEqual([{
      id: "user-login",
      email: "login@example.com",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    }]);
  });

  it("walks every Clerk page and records Clerk creation timestamps", async () => {
    state.pages = [
      { data: Array.from({ length: 100 }, (_, i) => clerkUser(`user-${i}`)), totalCount: 102 },
      { data: [clerkUser("user-100"), clerkUser("user-101")], totalCount: 102 },
    ];

    const result = await runClerkDirectoryBackfill();

    expect(result).toEqual({ scanned: 102, reconciled: 102, failed: 0 });
    expect(state.upserted).toHaveLength(102);
    expect(getClerkDirectorySyncHealth().status).toBe("ready");
    expect(vi.mocked(clerkClient.users.getUserList)).toHaveBeenCalledTimes(2);
  });

  it("exposes pending health while a backfill is still running", async () => {
    let releasePage!: (page: { data: any[]; totalCount: number }) => void;
    const pendingPage = new Promise<{ data: any[]; totalCount: number }>((resolve) => {
      releasePage = resolve;
    });
    vi.mocked(clerkClient.users.getUserList).mockImplementationOnce(() => pendingPage);

    const backfill = runClerkDirectoryBackfill();
    await Promise.resolve();

    expect(getClerkDirectorySyncHealth()).toMatchObject({
      status: "pending",
      message: "Clerk account reconciliation is in progress.",
    });

    releasePage({ data: [], totalCount: 0 });
    await backfill;
    expect(getClerkDirectorySyncHealth().status).toBe("ready");
  });

  it("keeps reconciling other accounts and reports partial failures", async () => {
    state.pages = [{
      data: [clerkUser("user-good"), clerkUser("user-bad")],
      totalCount: 2,
    }];
    state.failUserId = "user-bad";

    const result = await runClerkDirectoryBackfill();

    expect(result).toEqual({ scanned: 2, reconciled: 1, failed: 1 });
    expect(state.upserted.map(row => row.id)).toEqual(["user-good"]);
    expect(getClerkDirectorySyncHealth()).toMatchObject({
      status: "degraded",
      failedUsers: 1,
    });
  });
});