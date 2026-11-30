import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DifferentModelForm, SchoolQuoteForm } from "./ModelInquiryForms";
import { MODEL_INQUIRY_CONFIRMATION } from "../lib/modelShop";

const mocks = vi.hoisted(() => ({ createInquiry: vi.fn() }));
vi.mock("../lib/api", () => ({ api: { models: { createInquiry: mocks.createInquiry } } }));

const VARIANTS = [
  { id: "small-no-stand" as const, name: "Small, no stand" },
  { id: "life-size-no-stand" as const, name: "Life-size, no stand" },
  { id: "life-size-engraved-stand" as const, name: "Life-size, with engraved wood stand" },
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillSchool() {
  type(/^Name/, "Dana Ruiz");
  type(/^Organization/, "Lakeview College of Nursing");
  type(/^Role/, "Simulation lab coordinator");
  type(/^Email/, "dana@lakeview.edu");
  type(/^Model version/, "life-size-engraved-stand");
  type(/^Quantity/, "4");
  type(/^Purchase order or invoice/, "purchase_order");
  type(/^Tax-exempt/, "yes");
}

beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe("SchoolQuoteForm", () => {
  it("validates before sending anything", () => {
    render(<MemoryRouter><SchoolQuoteForm variants={VARIANTS} /></MemoryRouter>);
    fireEvent.click(screen.getByTestId("button-submit-school-quote"));
    expect(screen.getByTestId("school-quote-error")).toHaveTextContent("name, organization and role");
    expect(mocks.createInquiry).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByText(/do not include personal health information/)).toBeInTheDocument();
  });

  it("submits once, reuses submissionId after an error, and confirms on success", async () => {
    let reject!: (e: Error) => void;
    mocks.createInquiry.mockImplementationOnce(() => new Promise((_, r) => { reject = r; }));
    render(<MemoryRouter><SchoolQuoteForm variants={VARIANTS} /></MemoryRouter>);
    fillSchool();
    const form = screen.getByTestId("form-school-quote");
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(mocks.createInquiry).toHaveBeenCalledTimes(1);
    const first = mocks.createInquiry.mock.calls[0][0];
    expect(first).toMatchObject({
      type: "school_quote", name: "Dana Ruiz", organization: "Lakeview College of Nursing",
      modelVersion: "life-size-engraved-stand", quantity: 4, purchaseDocument: "purchase_order",
      taxExempt: "yes", phone: null, neededBy: null, website: "",
    });
    expect(first.submissionId).toMatch(UUID);
    reject(new Error("Network unavailable"));
    expect(await screen.findByTestId("school-quote-error")).toHaveTextContent("Network unavailable");

    mocks.createInquiry.mockResolvedValueOnce({ message: "ok" });
    fireEvent.submit(form);
    expect(await screen.findByTestId("school-quote-confirmation")).toHaveTextContent(MODEL_INQUIRY_CONFIRMATION);
    expect(MODEL_INQUIRY_CONFIRMATION).toBe("Thanks, we'll reply within 2 business days");
    expect(mocks.createInquiry.mock.calls[1][0].submissionId).toBe(first.submissionId);
    expect(screen.getByLabelText(/^Name/)).toHaveValue("");

    mocks.createInquiry.mockResolvedValueOnce({ message: "ok" });
    fillSchool();
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.createInquiry).toHaveBeenCalledTimes(3));
    expect(mocks.createInquiry.mock.calls[2][0].submissionId).not.toBe(first.submissionId);
  });
});

describe("DifferentModelForm", () => {
  it("rejects out-of-range quantity, then submits and shows the shared confirmation", async () => {
    mocks.createInquiry.mockResolvedValue({ message: "ok" });
    render(<MemoryRouter><DifferentModelForm /></MemoryRouter>);
    type(/^Name/, "Priya Natarajan");
    type(/^Email/, "priya@example.org");
    type(/^Requested condition or anatomy/, "Tetralogy of Fallot");
    type(/^Teaching use and level/, "Second-year BSN pediatrics lab");
    type(/^Quantity/, "101");
    const form = screen.getByTestId("form-different-model");
    fireEvent.submit(form);
    expect(screen.getByTestId("different-model-error")).toHaveTextContent("1 to 100");
    expect(mocks.createInquiry).not.toHaveBeenCalled();
    type(/^Quantity/, "2");
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await screen.findByTestId("different-model-confirmation")).toHaveTextContent(MODEL_INQUIRY_CONFIRMATION);
    expect(mocks.createInquiry).toHaveBeenCalledTimes(1);
    expect(mocks.createInquiry.mock.calls[0][0]).toMatchObject({
      type: "different_model", requestedAnatomy: "Tetralogy of Fallot", quantity: 2, website: "",
    });
  });
});
