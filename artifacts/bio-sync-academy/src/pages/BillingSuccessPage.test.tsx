import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTACT_HREF } from "../lib/contact";

const mocks = vi.hoisted(() => ({ confirm: vi.fn(), refresh: vi.fn() }));
vi.mock("../lib/api", () => ({ api: { stripe: { confirmCheckout: mocks.confirm } } }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ refreshAuthenticatedUser: mocks.refresh }) }));
vi.mock("../components/PageMeta", () => ({ default: () => null }));
import BillingSuccessPage from "./BillingSuccessPage";

function renderPage(path = "/billing/success?session_id=cs_fixture") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><BillingSuccessPage /></MemoryRouter></QueryClientProvider>);
  return invalidate;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mocks.refresh.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("billing confirmation", () => {
  it("retries four times then shows truthful pending copy and existing Contact", async () => {
    mocks.confirm.mockRejectedValue(new Error("not ready"));
    renderPage();
    await act(async () => {});
    expect(screen.getByText("Confirming your subscription…")).toBeInTheDocument();
    expect(screen.queryByText(/subscription is now active|receipt has been sent|credits added/i)).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(4_500); });
    expect(mocks.confirm).toHaveBeenCalledTimes(4);
    expect(screen.getByText("Confirmation pending")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute("href", CONTACT_HREF);
    expect(screen.queryByText(/receipt has been sent|credits added|subscription is now active/i)).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(mocks.confirm).toHaveBeenCalledTimes(4);
  });

  it("succeeds on a later attempt, refreshes identity and credit/subscription queries", async () => {
    mocks.confirm.mockRejectedValueOnce(new Error("not ready")).mockResolvedValueOnce({
      plan: "Pro", creditsGranted: 630, alreadyActivated: false,
    });
    const invalidate = renderPage();
    await act(async () => { await vi.advanceTimersByTimeAsync(1_500); });
    expect(screen.getByText("630 credits added to your account")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore Pathways" })).toHaveAttribute("href", "/pharmacology");
    expect(mocks.confirm).toHaveBeenCalledTimes(2);
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["credits-balance"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["stripe-subscription"] });
  });

  it("does not invent new credits for an already-confirmed checkout", async () => {
    mocks.confirm.mockResolvedValue({ plan: "Pro", creditsGranted: 0, alreadyActivated: true });
    renderPage();
    await act(async () => {});
    expect(screen.getByText("You're all set!")).toBeInTheDocument();
    expect(screen.queryByText(/credits added|receipt has been sent/i)).not.toBeInTheDocument();
  });

  it("does not trust URL plan or missing session as activation proof", () => {
    renderPage("/billing/success?plan=Max");
    expect(screen.getByText("Confirmation pending")).toBeInTheDocument();
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(screen.queryByText(/subscription is now active|Welcome to/)).not.toBeInTheDocument();
  });

  it("cancels retries on unmount", async () => {
    mocks.confirm.mockRejectedValue(new Error("not ready"));
    renderPage();
    await act(async () => {});
    cleanup();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(mocks.confirm).toHaveBeenCalledOnce();
  });
});