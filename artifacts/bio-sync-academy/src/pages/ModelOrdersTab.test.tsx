import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ModelOrdersTab from "./ModelOrdersTab";

const mocks = vi.hoisted(() => ({
  modelOrders: vi.fn(),
  missedModelOrders: vi.fn(),
  importModelOrder: vi.fn(),
  updateModelOrder: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  api: {
    admin: {
      modelOrders: mocks.modelOrders,
      missedModelOrders: mocks.missedModelOrders,
      importModelOrder: mocks.importModelOrder,
      updateModelOrder: mocks.updateModelOrder,
    },
  },
}));

const order = {
  id: "1189f09e-7283-4f69-8a28-2fd0677f4af1",
  checkoutSessionId: "cs_test_order",
  paymentIntentId: "pi_test_order",
  modelFamily: "turner-syndrome-heart",
  variantId: "small-no-stand",
  variantName: "Small, no stand",
  paidAmount: 15900,
  shippingAmount: 1000,
  currency: "usd",
  livemode: false,
  test: true,
  customerName: "Test Buyer",
  customerEmail: "buyer@example.test",
  shippingAddressLine1: "1 Test Street",
  shippingAddressLine2: null,
  shippingAddressCity: "Test City",
  shippingAddressState: "AZ",
  shippingAddressPostalCode: "85000",
  shippingAddressCountry: "US",
  status: "paid" as const,
  trackingNumber: null,
  createdAt: "2026-11-10T00:00:00.000Z",
  updatedAt: "2026-11-10T00:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.modelOrders.mockResolvedValue({ orders: [order] });
  mocks.missedModelOrders.mockResolvedValue({ sessions: [] });
  mocks.importModelOrder.mockResolvedValue({ order, created: true });
  mocks.updateModelOrder.mockResolvedValue({
    order: { ...order, status: "shipped", trackingNumber: "TRACK123" },
  });
});

describe("admin Model orders tab", () => {
  it("labels a Needs review order while retaining its TEST badge and free shipping total", async () => {
    mocks.modelOrders.mockResolvedValue({ orders: [{
      ...order, status: "needs_review", shippingAmount: 0, paidAmount: 14900,
      shippingReviewRequired: true, shippingReviewReason: "Alaska is outside the supported shipping area.",
    }] });
    render(<ModelOrdersTab />);
    const warning = await screen.findByTestId(`model-order-shipping-review-${order.id}`);
    expect(warning).toHaveTextContent("Needs review");
    expect(warning).toHaveTextContent("Alaska");
    expect(warning).toHaveTextContent("Do not produce or ship before review.");
    expect(screen.getByTestId(`model-order-test-badge-${order.id}`)).toHaveTextContent("TEST");
    expect(screen.getByLabelText(`Status for ${order.id}`)).toHaveValue("needs_review");
    expect(screen.getByText("$149.00 total")).toHaveTextContent("$0.00 shipping");
  });
  it("marks every sandbox order as TEST and saves status plus tracking", async () => {
    render(<ModelOrdersTab />);
    await screen.findByText("Small, no stand");
    expect(screen.getByTestId(`model-order-test-badge-${order.id}`)).toHaveTextContent("TEST");
    expect(screen.getByText("$159.00 total")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(`Status for ${order.id}`), { target: { value: "shipped" } });
    fireEvent.change(screen.getByLabelText(`Tracking number for ${order.id}`), { target: { value: "TRACK123" } });
    fireEvent.click(screen.getByRole("button", { name: "Save order updates" }));

    await waitFor(() => {
      expect(mocks.updateModelOrder).toHaveBeenCalledWith(order.id, {
        status: "shipped",
        trackingNumber: "TRACK123",
      });
    });
  });

  it("checks Stripe only after the admin clicks, then imports a missing paid session", async () => {
    const missing = {
      sessionId: "cs_test_missing",
      variantId: "life-size-no-stand",
      variantName: "Life-size, no stand",
      paidAmount: 31400,
      shippingAmount: 1500,
      currency: "usd",
      createdAt: 1794293226,
    };
    mocks.missedModelOrders.mockResolvedValue({ sessions: [missing] });
    render(<ModelOrdersTab />);
    await screen.findByText("Small, no stand");
    expect(mocks.missedModelOrders).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("button-check-missed-model-orders"));
    await screen.findByTestId(`missed-model-order-${missing.sessionId}`);
    expect(within(screen.getByTestId(`missed-model-order-${missing.sessionId}`)).getByText("TEST")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId(`button-import-model-order-${missing.sessionId}`));
    await waitFor(() => {
      expect(mocks.importModelOrder).toHaveBeenCalledWith(missing.sessionId);
    });
    expect(await screen.findByRole("status")).toHaveTextContent("The paid order was imported.");
  });
});
