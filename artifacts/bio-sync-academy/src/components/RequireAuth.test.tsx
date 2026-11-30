import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  loading: false,
  authError: null as string | null,
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => authState,
}));

import RequireAuth from "./RequireAuth";

function SignInDestination() {
  const location = useLocation();
  const from = (location.state as {
    from?: { pathname?: string; search?: string; hash?: string };
  } | null)?.from;
  return (
    <div>
      Sign in from {from
        ? `${from.pathname ?? ""}${from.search ?? ""}${from.hash ?? ""}`
        : "unknown"}
    </div>
  );
}

describe("RequireAuth", () => {
  beforeEach(() => {
    authState.isAuthenticated = false;
    authState.loading = false;
    authState.authError = null;
  });

  it("redirects signed-out visitors to sign-in and preserves the full destination", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard?tab=review#queue"]}>
        <Routes>
          <Route path="/dashboard" element={<RequireAuth><div>Dashboard</div></RequireAuth>} />
          <Route path="/sign-in" element={<SignInDestination />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Sign in from /dashboard?tab=review#queue")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
  });

  it("renders protected content for a signed-in Clerk session", () => {
    authState.isAuthenticated = true;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <RequireAuth><div>Dashboard</div></RequireAuth>
      </MemoryRouter>,
    );

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("renders neither content nor a redirect while identity is resolving", () => {
    authState.loading = true;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route path="/dashboard" element={<RequireAuth><div>Dashboard</div></RequireAuth>} />
          <Route path="/sign-in" element={<SignInDestination />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in from/)).not.toBeInTheDocument();
  });

  it("never mounts protected content after identity verification fails", () => {
    authState.authError = "Identity mismatch";

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route path="/dashboard" element={<RequireAuth><div>Dashboard query mounted</div></RequireAuth>} />
          <Route path="/sign-in" element={<SignInDestination />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Dashboard query mounted")).not.toBeInTheDocument();
    expect(screen.queryByText(/Sign in from/)).not.toBeInTheDocument();
  });
});