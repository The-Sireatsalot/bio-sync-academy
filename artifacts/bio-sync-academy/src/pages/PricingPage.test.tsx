import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pricing: vi.fn(),
  checkout: vi.fn(),
  features: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("../lib/api", () => ({ api: {
  config: { features: mocks.features },
  pricing: { tiers: mocks.pricing }, stripe: { checkout: mocks.checkout },
} }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock("../components/PageMeta", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { error: mocks.toast, info: vi.fn() } }));
import PricingPage from "./PricingPage";

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><PricingPage /></MemoryRouter></QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.features.mockResolvedValue({ pathwaysPublic: false });
});
afterEach(cleanup);

describe("pricing UI", () => {
  it("shows Free and a friendly failure instead of fabricated paid plans", async () => {
    mocks.pricing.mockRejectedValue(new Error("fixture pricing unavailable"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Pricing is temporarily unavailable, please try again");
    expect(screen.getByRole("button", { name: "Get Started Free" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Start Pro|Start Max|Buy Now/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry pricing" }));
    await waitFor(() => expect(mocks.pricing).toHaveBeenCalledTimes(2));
  });

  it("shows only the server's plans and surfaces the second-subscription message", async () => {
    mocks.pricing.mockResolvedValue({
      tiers: [{ id: "pro", name: "Pro", monthly: { price: 29.99, priceId: "price_fixture" },
        paidCreditsPerMonth: 630, highlighted: true, features: [] }],
      creditPacks: [],
    });
    mocks.checkout.mockRejectedValue(new Error("Use Manage subscriptions and invoices to reactivate."));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Start Pro" }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Use Manage subscriptions and invoices to reactivate."));
    expect(screen.queryByText("Max")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage subscriptions and invoices" })).toHaveAttribute("href", "/account");
  });

  it("hides pathway-generation costs and pathway generation/sharing plan copy while disabled", async () => {
    mocks.pricing.mockResolvedValue({
      tiers: [{
        id: "pro",
        name: "Pro",
        monthly: { price: 29.99, priceId: "price_fixture" },
        paidCreditsPerMonth: 630,
        highlighted: true,
        features: [
          "Unlimited NCLEX practice",
          "Generate study pathways from your notes",
          "Share pathways with your study group",
        ],
      }],
      creditPacks: [],
    });

    renderPage();

    expect(await screen.findByText("Unlimited NCLEX practice")).toBeInTheDocument();
    expect(screen.queryByText("Pathway generation")).not.toBeInTheDocument();
    expect(screen.queryByText("Generate study pathways from your notes")).not.toBeInTheDocument();
    expect(screen.queryByText("Share pathways with your study group")).not.toBeInTheDocument();
  });

  it("keeps pathway costs and features visible when the feature is enabled", async () => {
    mocks.features.mockResolvedValue({ pathwaysPublic: true });
    mocks.pricing.mockResolvedValue({
      tiers: [{
        id: "pro",
        name: "Pro",
        monthly: { price: 29.99, priceId: "price_fixture" },
        paidCreditsPerMonth: 630,
        highlighted: true,
        features: ["Generate study pathways from your notes", "Share pathways with your study group"],
      }],
      creditPacks: [],
    });

    renderPage();

    expect(await screen.findByText("Share pathways with your study group")).toBeInTheDocument();
    expect(screen.getByText("Pathway generation")).toBeInTheDocument();
    expect(screen.getByText("Generate study pathways from your notes")).toBeInTheDocument();
  });
});