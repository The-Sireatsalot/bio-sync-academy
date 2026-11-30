import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminPage from "./AdminPage";

const mockUseAuth = vi.fn();
const mockIsAdminEmail = vi.fn();
const mockStats = vi.fn();
const mockUsers = vi.fn();
const mockAnalytics = vi.fn();
const mockUserActivity = vi.fn();
const mockSettings = vi.fn();
const mockContent = vi.fn();
const mockPathways = vi.fn();
const mockAffiliates = vi.fn();
const mockSyncFailures = vi.fn();

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../lib/admin", () => ({
  isAdminEmail: (email: string | null | undefined) => mockIsAdminEmail(email),
}));

vi.mock("../lib/api", () => ({
  api: {
    admin: {
      stats: (...args: unknown[]) => mockStats(...args),
      users: (...args: unknown[]) => mockUsers(...args),
      analytics: (...args: unknown[]) => mockAnalytics(...args),
      userActivity: (...args: unknown[]) => mockUserActivity(...args),
      settings: { get: (...args: unknown[]) => mockSettings(...args) },
      content: { list: (...args: unknown[]) => mockContent(...args) },
      pathwaysList: (...args: unknown[]) => mockPathways(...args),
      clerkSyncFailures: (...args: unknown[]) => mockSyncFailures(...args),
    },
    affiliates: {
      list: (...args: unknown[]) => mockAffiliates(...args),
    },
  },
}));

vi.mock("../components/PageMeta", () => ({ default: () => null }));

const STATS = {
  totalUsers: 12,
  paidUsers: 3,
  activeToday: 2,
  nclexQuestionsGenerated: 40,
  maiaConversations: 5,
  pathwaysCreated: 7,
  communityPosts: {
    available: false,
    value: null,
    reason: "Community posts are not persisted yet.",
  },
  revenue: {
    available: false,
    value: null,
    reason: "Revenue totals are not available from a durable application source.",
  },
  directorySync: {
    status: "ready",
    message: null,
    failedUsers: 0,
    lastRunAt: "2026-09-02T12:00:00.000Z",
  },
};

const USERS = {
  users: [{
    id: "user-1",
    email: "student@example.com",
    plan: "Free",
    createdAt: "2026-01-01T00:00:00.000Z",
    subscriptionId: null,
  }],
  total: 1,
  returned: 1,
  limit: 500,
  isCapped: false,
};

function analyticsFixture() {
  const feature = {
    total: 1,
    uniqueUsers: 1,
    last7Days: 1,
    last30Days: 1,
    dailyBuckets: [],
  };
  return {
    features: {
      maiaChat: { ...feature, uniqueUsers: null, uniqueConversations: 1 },
      pathwayProgress: feature,
      srsReviews: feature,
      medMath: { ...feature, accuracy: 100 },
      quizPractice: feature,
      nclexGeneration: feature,
      fileUploads: feature,
      miniQuiz: feature,
      creditUsage: { ...feature, breakdown: [] },
    },
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminPage />
    </MemoryRouter>,
  );
}

async function flushRequests() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-02T12:00:00.000Z"));
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({
    user: { id: "admin-1", name: "Admin", email: "admin@example.com", plan: "max", avatar: null },
    isAuthenticated: true,
  });
  mockIsAdminEmail.mockImplementation((email: string | null | undefined) =>
    (email ?? "").trim().toLowerCase() === "admin@example.com",
  );
  mockStats.mockResolvedValue(STATS);
  mockUsers.mockResolvedValue(USERS);
  mockAnalytics.mockResolvedValue(analyticsFixture());
  mockUserActivity.mockResolvedValue({ users: [], total: 0 });
  mockSettings.mockResolvedValue({
    maiaEnabled: true,
    communityPosting: true,
    contentDiscovery: true,
    newRegistrations: true,
    maintenanceMode: false,
  });
  mockContent.mockResolvedValue({ content: [], total: 0 });
  mockPathways.mockResolvedValue({ pathways: [] });
  mockAffiliates.mockResolvedValue({ affiliates: [] });
  mockSyncFailures.mockResolvedValue({ failures: [], total: 0 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AdminPage hourly freshness", () => {
  it.each([false, true])("hides the Inquiries tab and overview card with the flag off (DEV=%s)", async dev => {
    vi.stubEnv("DEV", dev);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "false");
    try {
      renderPage();
      await flushRequests();
      expect(screen.queryByRole("button", { name: "Inquiries" })).not.toBeInTheDocument();
      expect(screen.queryByText("School quotes and different-model requests")).not.toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("uses the normalized admin helper for the panel gate", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "admin-1", name: "Admin", email: " ADMIN@EXAMPLE.COM ", plan: "max", avatar: null },
      isAuthenticated: true,
    });

    renderPage();
    await flushRequests();

    expect(mockIsAdminEmail).toHaveBeenCalledWith(" ADMIN@EXAMPLE.COM ");
    expect(mockUsers).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Admin Panel")).toBeInTheDocument();
  });

  it("keeps non-admin users out of the panel and does not fetch admin data", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "student-1", name: "Student", email: "student@example.com", plan: "free", avatar: null },
      isAuthenticated: true,
    });

    renderPage();
    await flushRequests();

    expect(screen.getByText("Access Denied")).toBeInTheDocument();
    expect(mockUsers).not.toHaveBeenCalled();
    expect(mockStats).not.toHaveBeenCalled();
  });

  it("keeps an unverified allowlisted Clerk account out of the panel", async () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: "admin-1",
        name: "Admin",
        email: "admin@example.com",
        emailVerified: false,
        plan: "max",
        avatar: null,
      },
      isAuthenticated: true,
    });

    renderPage();
    await flushRequests();

    expect(screen.getByText("Access Denied")).toBeInTheDocument();
    expect(mockUsers).not.toHaveBeenCalled();
    expect(mockStats).not.toHaveBeenCalled();
  });

  it("shows directory synchronization health instead of hiding an incomplete response", async () => {
    mockUsers.mockResolvedValue({
      ...USERS,
      sync: {
        status: "degraded",
        message: "Clerk account synchronization is unavailable. Retry the repair flow.",
        failedUsers: 1,
        lastRunAt: "2026-09-02T12:00:00.000Z",
      },
    });

    renderPage();
    await flushRequests();
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    await flushRequests();

    expect(screen.getByRole("alert")).toHaveTextContent("Retry the repair flow");
    expect(screen.getByText("student@example.com")).toBeInTheDocument();
  });

  it("fetches the initial active section and shows its successful fetch time", async () => {
    renderPage();
    await flushRequests();

    expect(mockUsers).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Last updated 12:00 PM")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("NCLEX Questions Generated")).toBeInTheDocument();
    expect(screen.getByText("Community Posts")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });

  it("renders the successful Users response with its complete directory state", async () => {
    mockUsers.mockResolvedValue({
      ...USERS,
      users: [
        ...USERS.users,
        {
          id: "max-user",
          email: "max@example.com",
          plan: "Max",
          verified: false,
          createdAt: "2026-01-02T00:00:00.000Z",
          subscriptionId: null,
        },
      ],
      total: 501,
      returned: 500,
      isCapped: true,
    });

    renderPage();
    await flushRequests();
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    await flushRequests();

    expect(screen.getByText("max@example.com")).toBeInTheDocument();
    expect(screen.getByText("Max")).toBeInTheDocument();
    expect(screen.getByText("2 of 501 users shown · limited to 500")).toBeInTheDocument();
  });

  it("shows the server-classified Pro plan after a fresh Users response", async () => {
    mockUsers.mockResolvedValue({
      ...USERS,
      users: [{
        id: "chad-user",
        email: "chad.l.lewis@endgameenhancements.com",
        plan: "Pro",
        verified: true,
        createdAt: "2026-09-19T00:00:00.000Z",
        subscriptionId: "sub_chad_active",
      }],
    });

    renderPage();
    await flushRequests();
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    await flushRequests();

    expect(screen.getByText("chad.l.lewis@endgameenhancements.com")).toBeInTheDocument();
    expect(screen.getByText("Pro")).toBeInTheDocument();
  });

  it("shows a safe Users error with Retry, then clears it after a successful retry", async () => {
    mockUsers
      .mockResolvedValueOnce(USERS)
      .mockRejectedValueOnce(new Error('relation "stripe.subscriptions" does not exist'))
      .mockResolvedValue(USERS);

    renderPage();
    await flushRequests();
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    await flushRequests();

    expect(screen.getByRole("alert")).toHaveTextContent("The user directory is temporarily unavailable. Please retry.");
    expect(screen.getByRole("alert")).not.toHaveTextContent("stripe.subscriptions");
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await flushRequests();

    expect(mockUsers).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("student@example.com")).toBeInTheDocument();
  });

  it("refreshes the active section once after exactly one hour", async () => {
    renderPage();
    await flushRequests();
    vi.clearAllMocks();

    await act(async () => {
      vi.advanceTimersByTime(60 * 60 * 1000 - 1);
    });
    expect(mockStats).not.toHaveBeenCalled();
    expect(mockUsers).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockStats).toHaveBeenCalledTimes(1);
    expect(mockUsers).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Last updated 1:00 PM")).toBeInTheDocument();
  });

  it("cleans up the hourly timer when the panel unmounts", async () => {
    const { unmount } = renderPage();
    await flushRequests();
    vi.clearAllMocks();
    unmount();

    await act(async () => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(mockStats).not.toHaveBeenCalled();
    expect(mockUsers).not.toHaveBeenCalled();
  });

  it("manual refreshes the current tab without changing the displayed state", async () => {
    renderPage();
    await flushRequests();
    vi.setSystemTime(new Date("2026-09-02T12:01:00.000Z"));
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await flushRequests();

    expect(mockStats).toHaveBeenCalledTimes(2);
    expect(mockUsers).toHaveBeenCalledTimes(2);
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Last updated 12:01 PM")).toBeInTheDocument();
  });

  it("keeps the last successful values and offers retry after a scheduled failure", async () => {
    renderPage();
    await flushRequests();
    mockStats.mockRejectedValueOnce(new Error("database unavailable"));

    await act(async () => {
      vi.advanceTimersByTime(60 * 60 * 1000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Showing the last successful data");
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });

  it("refreshes only the newly active tab rather than hidden sections", async () => {
    renderPage();
    await flushRequests();
    fireEvent.click(screen.getByRole("button", { name: "Analytics" }));
    await flushRequests();
    vi.clearAllMocks();

    await act(async () => {
      vi.advanceTimersByTime(60 * 60 * 1000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockAnalytics).toHaveBeenCalledTimes(1);
    expect(mockUserActivity).toHaveBeenCalledTimes(1);
    expect(mockStats).not.toHaveBeenCalled();
    expect(mockUsers).not.toHaveBeenCalled();
  });

  it("stops scheduling refreshes when authentication is lost", async () => {
    const { rerender } = renderPage();
    await flushRequests();
    vi.clearAllMocks();

    mockUseAuth.mockReturnValue({ user: null, isAuthenticated: false });
    rerender(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await act(async () => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(mockStats).not.toHaveBeenCalled();
    expect(mockUsers).not.toHaveBeenCalled();
  });
});