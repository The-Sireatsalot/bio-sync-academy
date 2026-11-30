import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const authMocks = vi.hoisted(() => ({
  logout: vi.fn(),
  isSigningOut: false,
  authError: null as string | null,
  retryAuthentication: vi.fn(),
  userState: {
    isLoaded: true,
    isSignedIn: false,
    user: null as null | {
      primaryEmailAddress: { emailAddress: string };
    },
  },
}));

vi.mock("@clerk/react", () => ({
  SignIn: (props: Record<string, unknown>) => <div data-testid="clerk-sign-in" data-fallback={props.fallbackRedirectUrl} data-force={props.forceRedirectUrl} />,
  useUser: () => authMocks.userState,
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    logout: authMocks.logout,
    isSigningOut: authMocks.isSigningOut,
    authError: authMocks.authError,
    retryAuthentication: authMocks.retryAuthentication,
  }),
}));

vi.mock("../components/PageMeta", () => ({
  default: () => null,
}));

import SignInPage from "./SignInPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/sign-in"]}>
      <SignInPage />
    </MemoryRouter>,
  );
}

describe("SignInPage", () => {
  beforeEach(() => {
    authMocks.logout.mockReset();
    authMocks.logout.mockResolvedValue(undefined);
    authMocks.isSigningOut = false;
    authMocks.authError = null;
    authMocks.retryAuthentication.mockReset();
    authMocks.userState.isLoaded = true;
    authMocks.userState.isSignedIn = false;
    authMocks.userState.user = null;
  });

  it("renders Clerk sign-in when there is no active account", () => {
    renderPage();

    expect(screen.getByTestId("clerk-sign-in")).toBeInTheDocument();
    expect(screen.getByTestId("clerk-sign-in")).toHaveAttribute("data-fallback", "/dashboard");
  });

  it("preserves the requested protected route after sign-in", () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/sign-in", state: { from: { pathname: "/review", search: "?due=1" } } }]}>
        <SignInPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("clerk-sign-in")).toHaveAttribute("data-force", "/review?due=1");
  });

  it("requires an explicit account switch when another account is active", async () => {
    authMocks.userState.isSignedIn = true;
    authMocks.userState.user = {
      primaryEmailAddress: { emailAddress: "chad@example.com" },
    };

    renderPage();

    expect(screen.getByText("chad@example.com")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out and use another account" }),
    );

    expect(authMocks.logout).toHaveBeenCalledOnce();
  });

  it("keeps the active account visible and explains how to recover when switching fails", async () => {
    authMocks.userState.isSignedIn = true;
    authMocks.userState.user = {
      primaryEmailAddress: { emailAddress: "admin@example.com" },
    };
    authMocks.logout.mockRejectedValueOnce(new Error("network unavailable"));

    renderPage();
    await userEvent.click(
      screen.getByRole("button", { name: "Sign out and use another account" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your current account is still active",
    );
    expect(screen.getByText("admin@example.com")).toBeInTheDocument();
  });

  it("lets an active Clerk account retry failed server verification", async () => {
    authMocks.userState.isSignedIn = true;
    authMocks.userState.user = {
      primaryEmailAddress: { emailAddress: "admin@example.com" },
    };
    authMocks.authError = "We couldn't verify this account with the server.";

    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Retry account verification" }));

    expect(authMocks.retryAuthentication).toHaveBeenCalledOnce();
  });
});