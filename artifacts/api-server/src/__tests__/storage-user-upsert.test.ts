import { describe, expect, it, vi } from "vitest";

const { insertMock, usersTable } = vi.hoisted(() => ({
  insertMock: vi.fn(),
  usersTable: { id: { name: "id" } },
}));

vi.mock("@workspace/db", () => ({
  db: { insert: insertMock },
  users: usersTable,
}));

import { Storage } from "../stripe/storage";

describe("Storage.upsertUser", () => {
  it("updates only Clerk-owned identity fields and leaves billing columns untouched", async () => {
    const returning = vi.fn().mockResolvedValue([{
      id: "user-1",
      email: "new@example.com",
      stripeCustomerId: "cus_existing",
      stripeSubscriptionId: "sub_existing",
    }]);
    const onConflictDoUpdate = vi.fn().mockReturnValue({ returning });
    const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
    insertMock.mockReturnValue({ values });

    const createdAt = new Date("2026-01-02T03:04:05.000Z");
    const result = await new Storage().upsertUser("user-1", "new@example.com", createdAt);

    expect(result?.stripeCustomerId).toBe("cus_existing");
    expect(values).toHaveBeenCalledWith({
      id: "user-1",
      email: "new@example.com",
      createdAt,
    });
    expect(onConflictDoUpdate).toHaveBeenCalledWith({
      target: usersTable.id,
      set: { email: "new@example.com", createdAt },
    });
    expect(onConflictDoUpdate.mock.calls[0][0].set).not.toHaveProperty("stripeCustomerId");
    expect(onConflictDoUpdate.mock.calls[0][0].set).not.toHaveProperty("stripeSubscriptionId");
  });
});