import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  clerk: {
    user: null as any,
    isLoaded: true,
    signOut: vi.fn(),
  },
  me: vi.fn(),
  clearLocalSession: vi.fn(),
  attribute: vi.fn(),
  saveShared: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@clerk/react", () => ({
  useUser: () => ({ user: mocks.clerk.user, isLoaded: mocks.clerk.isLoaded }),
  useClerk: () => ({ signOut: mocks.clerk.signOut }),
}));

vi.mock("../lib/api", () => ({
  api: {
    auth: {
      me: mocks.me,
      clearLocalSession: mocks.clearLocalSession,
      loginDev: vi.fn(),
      logout: mocks.logout,
    },
    affiliates: { attribute: mocks.attribute },
    pathways: { saveShared: mocks.saveShared },
  },
}));

import { AuthProvider, useAuth } from "./AuthContext";

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={["/dashboard"]}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            {children}
            <CurrentPath />
          </AuthProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
  };
}

function CurrentPath() {
  return <span data-testid="current-path">{useLocation().pathname}</span>;
}

function clerkUser(id: string, email: string) {
  return {
    id,
    fullName: email,
    primaryEmailAddress: {
      emailAddress: email,
      verification: { status: "verified" },
    },
    publicMetadata: {},
    imageUrl: null,
  };
}

describe("AuthProvider identity settlement", () => {
  beforeEach(() => {
    mocks.clerk.user = null;
    mocks.clerk.isLoaded = true;
    mocks.clerk.signOut.mockReset().mockResolvedValue(undefined);
    mocks.me.mockReset().mockRejectedValue({ status: 401 });
    mocks.clearLocalSession.mockReset();
    mocks.attribute.mockReset();
    mocks.saveShared.mockReset();
    mocks.logout.mockReset().mockResolvedValue({ ok: true });
    localStorage.clear();
  });

  it("does not expose a Clerk identity until the API recognizes the same user", async () => {
    let resolveMe!: (user: any) => void;
    mocks.clerk.user = clerkUser("user-1", "student@example.com");
    mocks.me.mockReturnValueOnce(new Promise((resolve) => { resolveMe = resolve; }));
    const queryClient = new QueryClient();
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperFor(queryClient) });

    expect(result.current.loading).toBe(true);
    expect(result.current.user).toBeNull();

    resolveMe({
      id: "user-1",
      name: "Student",
      email: "student@example.com",
      plan: "pro",
      avatar: null,
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user?.id).toBe("user-1");
    expect(result.current.isAuthenticated).toBe(true);
    expect(mocks.clearLocalSession).toHaveBeenCalled();
    expect(mocks.logout).toHaveBeenCalledOnce();
  });

  it("retries a stale server identity until the new account is recognized", async () => {
    mocks.clerk.user = clerkUser("user-2", "admin@example.com");
    mocks.me
      .mockResolvedValueOnce({
        id: "user-1",
        name: "Student",
        email: "student@example.com",
        plan: "free",
        avatar: null,
      })
      .mockResolvedValueOnce({
        id: "user-2",
        name: "Admin",
        email: "admin@example.com",
        plan: "max",
        avatar: null,
      });
    const { result } = renderHook(() => useAuth(), {
      wrapper: wrapperFor(new QueryClient()),
    });

    expect(result.current.user).toBeNull();
    await waitFor(() => expect(result.current.user?.id).toBe("user-2"));
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.authError).toBeNull();
    expect(mocks.me).toHaveBeenCalledTimes(2);
  });

  it("offers recovery after bounded identity verification fails", async () => {
    mocks.clerk.user = clerkUser("user-2", "admin@example.com");
    mocks.me.mockResolvedValue({
      id: "user-1",
      name: "Student",
      email: "student@example.com",
      plan: "free",
      avatar: null,
    });
    const { result } = renderHook(() => useAuth(), {
      wrapper: wrapperFor(new QueryClient()),
    });

    await waitFor(() => expect(result.current.authError).toMatch(/couldn't verify/i), {
      timeout: 3_000,
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.user).toBeNull();
    expect(mocks.me).toHaveBeenCalledTimes(4);
  });

  it("hides account A synchronously and delays account mutations while B settles", async () => {
    mocks.clerk.user = clerkUser("user-a", "a@example.com");
    mocks.me.mockResolvedValueOnce({
      id: "user-a",
      name: "A",
      email: "a@example.com",
      plan: "free",
      avatar: null,
    });
    const queryClient = new QueryClient();
    const rendered = renderHook(() => useAuth(), { wrapper: wrapperFor(queryClient) });
    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-a"));
    queryClient.setQueryData(["private", "user-a"], { secret: true });

    localStorage.setItem("referral_code", "pending-code");
    localStorage.setItem("referral_code_expiry", String(Date.now() + 60_000));
    let settleB!: (user: any) => void;
    mocks.me.mockReturnValueOnce(new Promise((resolve) => { settleB = resolve; }));
    mocks.clerk.user = clerkUser("user-b", "b@example.com");

    rendered.rerender();

    expect(rendered.result.current.user).toBeNull();
    expect(rendered.result.current.loading).toBe(true);
    expect(mocks.attribute).not.toHaveBeenCalled();
    await waitFor(() => expect(queryClient.getQueryCache().getAll()).toHaveLength(0));

    settleB({
      id: "user-b",
      name: "B",
      email: "b@example.com",
      plan: "pro",
      avatar: null,
    });

    await waitFor(() => expect(rendered.result.current.user?.id).toBe("user-b"));
    expect(mocks.attribute).toHaveBeenCalledWith("pending-code");
  });

  it("awaits sign-out and clears account-scoped query data", async () => {
    mocks.clerk.user = clerkUser("user-1", "student@example.com");
    mocks.me.mockResolvedValueOnce({
      id: "user-1",
      name: "Student",
      email: "student@example.com",
      plan: "free",
      avatar: null,
    });
    let releaseSignOut!: () => void;
    mocks.clerk.signOut.mockReturnValueOnce(new Promise<void>((resolve) => {
      releaseSignOut = resolve;
    }));
    const queryClient = new QueryClient();
    queryClient.setQueryData(["private", "user-1"], { secret: true });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperFor(queryClient) });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    let logoutPromise!: Promise<void>;
    act(() => {
      logoutPromise = result.current.logout();
    });
    await waitFor(() => expect(result.current.isSigningOut).toBe(true));
    expect(queryClient.getQueryData(["private", "user-1"])).toEqual({ secret: true });

    releaseSignOut();
    await act(async () => logoutPromise);

    expect(result.current.isSigningOut).toBe(false);
    expect(result.current.user).toBeNull();
    expect(queryClient.getQueryData(["private", "user-1"])).toBeUndefined();
    expect(mocks.clearLocalSession).toHaveBeenCalled();
    expect(mocks.logout).toHaveBeenCalled();
    expect(mocks.logout.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.clerk.signOut.mock.invocationCallOrder[0],
    );
    expect(
      mocks.clearLocalSession.mock.invocationCallOrder[
        mocks.clearLocalSession.mock.invocationCallOrder.length - 1
      ],
    ).toBeGreaterThan(mocks.clerk.signOut.mock.invocationCallOrder[0]);
    expect(screen.getByTestId("current-path")).toHaveTextContent("/");
  });
});