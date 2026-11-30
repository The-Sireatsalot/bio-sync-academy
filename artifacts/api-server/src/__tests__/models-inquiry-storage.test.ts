import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(), values: vi.fn(), onConflictDoNothing: vi.fn(), returning: vi.fn(),
  select: vi.fn(), from: vi.fn(), where: vi.fn(), limit: vi.fn(),
  update: vi.fn(), set: vi.fn(), updateWhere: vi.fn(),
  submissionColumn: { name: "submission_id" },
}));
vi.mock("@workspace/db", () => ({
  db: { insert: mocks.insert, select: mocks.select, update: mocks.update },
  modelInquiries: { submissionId: mocks.submissionColumn },
}));
import { createModelInquiry, updateModelInquiryNotification } from "../lib/modelInquiries";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insert.mockReturnValue({ values: mocks.values });
  mocks.values.mockReturnValue({ onConflictDoNothing: mocks.onConflictDoNothing });
  mocks.onConflictDoNothing.mockReturnValue({ returning: mocks.returning });
  mocks.select.mockReturnValue({ from: mocks.from });
  mocks.from.mockReturnValue({ where: mocks.where });
  mocks.where.mockReturnValue({ limit: mocks.limit });
  mocks.update.mockReturnValue({ set: mocks.set });
  mocks.set.mockReturnValue({ where: mocks.updateWhere });
});

describe("model inquiry submission idempotency", () => {
  it("uses the unique submission ID and returns the existing row on conflict", async () => {
    const input = { type: "different_model" as const, submissionId: "fixture-id", fields: { name: "Fixture" } };
    const row = { id: "stored-id", ...input };
    mocks.returning.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    mocks.limit.mockResolvedValue([row]);
    expect(await createModelInquiry(input)).toEqual({ inquiry: row, created: true });
    expect(await createModelInquiry(input)).toEqual({ inquiry: row, created: false });
    expect(mocks.onConflictDoNothing).toHaveBeenCalledWith({ target: mocks.submissionColumn });
    expect(mocks.values).toHaveBeenCalledWith(input);
  });

  it("stores skipped in the existing notification column without a sent timestamp", async () => {
    await updateModelInquiryNotification("stored-id", "skipped");
    expect(mocks.set).toHaveBeenCalledWith({
      notificationStatus: "skipped",
      notificationSentAt: null,
      updatedAt: expect.any(Date),
    });
    expect(mocks.updateWhere).toHaveBeenCalledTimes(1);
  });
});
