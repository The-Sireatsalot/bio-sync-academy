import { render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  features: vi.fn(),
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mocks.useAuth(),
}));
vi.mock("../lib/api", () => ({
  api: { config: { features: () => mocks.features() } },
}));
vi.mock("../lib/admin", () => ({
  isAdminEmail: (email?: string) => email === "admin@example.com",
}));

import PathwaysFeatureRoute from "./PathwaysFeatureRoute";

function renderRoute(path = "/pathways") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path="/pathways"
              element={
                <PathwaysFeatureRoute>
                  <div>Pathway page content</div>
                </PathwaysFeatureRoute>
              }
            />
            <Route path="/dashboard" element={<div>Dashboard destination</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("PathwaysFeatureRoute", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({ user: { email: "student@example.com" } });
  });

  it("adds noindex while checking availability, then redirects non-admins when disabled", async () => {
    let resolveFlags!: (value: { pathwaysPublic: boolean }) => void;
    mocks.features.mockReturnValue(
      new Promise(resolve => { resolveFlags = resolve; }),
    );

    renderRoute();

    expect(screen.getByRole("status")).toHaveTextContent("Checking availability");
    await waitFor(() => {
      expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
        "content",
        "noindex, nofollow",
      );
    });

    resolveFlags({ pathwaysPublic: false });
    expect(await screen.findByText("Dashboard destination")).toBeInTheDocument();
    expect(screen.queryByText("Pathway page content")).not.toBeInTheDocument();
  });

  it("allows the feature when enabled and preserves administrator access while disabled", async () => {
    mocks.features.mockResolvedValue({ pathwaysPublic: true });
    const publicRender = renderRoute();
    expect(await screen.findByText("Pathway page content")).toBeInTheDocument();
    publicRender.unmount();

    mocks.useAuth.mockReturnValue({ user: { email: "admin@example.com" } });
    mocks.features.mockResolvedValue({ pathwaysPublic: false });
    renderRoute();
    expect(await screen.findByText("Pathway page content")).toBeInTheDocument();
  });
});
