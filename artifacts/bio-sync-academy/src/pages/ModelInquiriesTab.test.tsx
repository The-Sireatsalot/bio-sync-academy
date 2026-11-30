import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ModelInquiriesTab from "./ModelInquiriesTab";

const mocks = vi.hoisted(() => ({ list: vi.fn(), update: vi.fn() }));
vi.mock("../lib/api", () => ({ api: { admin: { modelInquiries: mocks.list, updateModelInquiry: mocks.update } } }));

const INQ = {
  id: "inq_1", type: "school_quote", status: "new", notificationStatus: "failed",
  fields: { name: "Dana Ruiz", organization: "Lakeview College", notes: "<b>not html</b>", quantity: 4 },
  createdAt: "2025-03-04T15:12:00.000Z", updatedAt: "2025-03-04T15:12:00.000Z",
};

beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe("ModelInquiriesTab", () => {
  it("lists inquiry fields as plain text and updates status with refresh", async () => {
    mocks.list.mockResolvedValueOnce({ inquiries: [INQ] }).mockResolvedValueOnce({ inquiries: [{ ...INQ, status: "replied" }] });
    mocks.update.mockResolvedValue({ inquiry: { ...INQ, status: "replied" } });
    render(<ModelInquiriesTab />);
    const card = await screen.findByTestId("inquiry-inq_1");
    expect(card).toHaveTextContent("School quote");
    expect(card).toHaveTextContent("Notification: failed");
    expect(card).toHaveTextContent("<b>not html</b>");
    fireEvent.change(screen.getByTestId("select-inquiry-status-inq_1"), { target: { value: "replied" } });
    fireEvent.click(screen.getByTestId("button-save-inquiry-inq_1"));
    expect(mocks.update).toHaveBeenCalledWith("inq_1", "replied");
    await waitFor(() => expect(screen.getByTestId("inquiry-status-inq_1")).toHaveTextContent("replied"));
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });

  it("shows an error when the status update fails", async () => {
    mocks.list.mockResolvedValue({ inquiries: [INQ] });
    mocks.update.mockRejectedValue(new Error("Forbidden"));
    render(<ModelInquiriesTab />);
    fireEvent.change(await screen.findByTestId("select-inquiry-status-inq_1"), { target: { value: "closed" } });
    fireEvent.click(screen.getByTestId("button-save-inquiry-inq_1"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
  });

  it("labels a development email-off notification as skipped", async () => {
    mocks.list.mockResolvedValue({ inquiries: [{ ...INQ, notificationStatus: "skipped" }] });
    render(<ModelInquiriesTab />);
    expect(await screen.findByTestId("inquiry-inq_1")).toHaveTextContent("Notification: skipped");
  });
});
