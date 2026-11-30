/**
 * ClinicalHubPage — identity-isolation tests
 *
 * Verifies that paid-content state (unlockedMap / rationalesMap) is wiped
 * immediately whenever the signed-in userId changes, and that in-flight rationale
 * fetches started under User A can never mutate state once the user becomes User B.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import ClinicalHubPage, { HubConfig } from "./ClinicalHubPage";

// ── Mocks ──────────────────────────────────────────────────────────────────────

// Control useAuth so tests can swap userId without touching Clerk.
const mockUseAuth = vi.fn();
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

// Controllable API stubs for credits endpoints.
const mockEntitlement = vi.fn();
const mockRationale = vi.fn();
const mockConsume = vi.fn();
vi.mock("../lib/api", () => ({
  api: {
    credits: {
      entitlement: (...args: unknown[]) => mockEntitlement(...args),
      rationale: (...args: unknown[]) => mockRationale(...args),
      consume: (...args: unknown[]) => mockConsume(...args),
    },
  },
}));

vi.mock("./PageMeta", () => ({ default: () => null }));
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// ── Minimal hub config ─────────────────────────────────────────────────────────

const Q1 = {
  id: "q1",
  topic: "Pharm",
  stem: "Which drug is a beta blocker?",
  options: [
    { letter: "A", text: "Metoprolol" },
    { letter: "B", text: "Lisinopril" },
  ],
  correct: "A",
};

const THEME: HubConfig["theme"] = {
  badgeClasses: "badge",
  accentText: "text-blue-400",
  cardHoverBorder: "hover:border-blue-500/40",
  downloadBtnClasses: "btn-dl",
  questionOptionHover: "hover:border-blue-500/50",
  revealBtnClasses: "btn-reveal",
  rationaleAccent: "text-blue-400",
  scorePanelClasses: "score-panel",
  scoreAccent: "text-blue-400",
};

const CONFIG: HubConfig = {
  metaTitle: "Test Hub",
  metaDescription: "Test hub",
  metaPath: "/test",
  badge: <span>Badge</span>,
  headingLine1: "Test",
  headingAccent: "Hub",
  headingLine2: "",
  subtitle: "Test subtitle",
  featureBullets: ["Feature 1"],
  theme: THEME,
  cheatSheets: [],
  video: null,
  questions: [Q1],
  featureKeyPrefix: "test-hub",
  scorePerfectText: "Perfect!",
  cta: { kind: "standard", heading: "CTA heading", subtext: "CTA sub" },
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function authAs(id: string | null) {
  mockUseAuth.mockReturnValue({
    user: id ? { id, name: "User", email: `${id}@test.com`, plan: "pro", avatar: null } : null,
  });
}

function renderHub() {
  return render(
    <MemoryRouter>
      <ClinicalHubPage config={CONFIG} />
    </MemoryRouter>,
  );
}

/** Click option A to mark the question as answered. */
async function answerQuestion(user: ReturnType<typeof userEvent.setup>) {
  // The option button contains "A" (the letter badge) and "Metoprolol" (the text).
  const optionBtn = screen.getAllByRole("button").find((b) =>
    b.textContent?.includes("Metoprolol"),
  );
  if (!optionBtn) throw new Error("Option button for Metoprolol not found");
  await user.click(optionBtn);
}

/**
 * The rationale section in the component renders an exact heading "Full Rationale"
 * (capitalised) when a question is unlocked. Static page prose uses lowercase
 * "full rationale", so an exact-case query distinguishes the two.
 */
function queryRationaleHeading() {
  // getAllByText returns all matches; filter to the one that is the section label.
  return screen.queryAllByText("Full Rationale").find(
    (el) => el.tagName === "P" && el.classList.contains("font-bold"),
  );
}

// ── Tests ──────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  authAs(null);
  mockEntitlement.mockResolvedValue({ owned: false });
  mockRationale.mockResolvedValue({ rationale: "" });
  mockConsume.mockResolvedValue({ alreadyOwned: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cheat sheet request card", () => {
  it("opens the shared form safely and sends only the hub-location event", async () => {
    const gtag = vi.fn();
    vi.stubGlobal("gtag", gtag);
    const user = userEvent.setup();
    renderHub();

    const link = screen.getByRole("link", { name: "Request a cheat sheet" });
    expect(link).toHaveAttribute("href", "https://forms.gle/FNCVX9ntkMXK8DUh7");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("heading", {
      name: "Request a cheat sheet — tell us what you want next",
    })).toBeInTheDocument();

    link.addEventListener("click", (event) => event.preventDefault());
    await user.click(link);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "request_click", { location: "hub" });
  });
});

describe("initial-mount identity guard (page reload)", () => {
  it("shows no rationale section on fresh mount when userId is null (logged-out)", async () => {
    const user = userEvent.setup();

    // Simulate a page reload where the browser starts with no signed-in user.
    authAs(null);
    // Even if a previous session had owned entitlements, the component starts fresh.
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockResolvedValue({ rationale: "Should never appear on reload" });

    renderHub();

    // Answer the question so the rationale/reveal section would render if unlocked.
    await answerQuestion(user);

    // No "Full Rationale" section — the component must NOT show paid content on mount
    // when there is no signed-in user, regardless of what the API would return.
    expect(queryRationaleHeading()).toBeUndefined();
    expect(screen.queryByText("Should never appear on reload")).not.toBeInTheDocument();

    // The entitlement API must NOT have been called — no userId means no fetches.
    expect(mockEntitlement).not.toHaveBeenCalled();

    // The "Reveal Explanation" button IS present because the question is answered
    // and the rationale is locked (logged-out users see the lock prompt).
    expect(
      screen.getByRole("button", { name: /Reveal Explanation/i }),
    ).toBeInTheDocument();
  });

  it("User B sees clean state on fresh mount even when User A data could be cached", async () => {
    const user = userEvent.setup();

    // Pre-seed sessionStorage with User A keys to simulate a browser reload
    // where a previous session may have written data.
    const userASessionKey = "test-hub-q1-rationale-user-a";
    sessionStorage.setItem(userASessionKey, "User A cached rationale");

    // Fresh mount directly as User B — no prior React state for User A.
    authAs("user-b");
    // User B has NOT purchased anything.
    mockEntitlement.mockResolvedValue({ owned: false });
    mockRationale.mockResolvedValue({ rationale: "User B rationale" });

    renderHub();

    // Wait for entitlement fetches to settle for User B.
    await waitFor(() => expect(mockEntitlement).toHaveBeenCalled());

    // Answer the question.
    await answerQuestion(user);

    // No "Full Rationale" section — User B owns nothing.
    expect(queryRationaleHeading()).toBeUndefined();
    expect(screen.queryByText("User A cached rationale")).not.toBeInTheDocument();
    expect(screen.queryByText("User B rationale")).not.toBeInTheDocument();

    // The "Reveal Explanation" button is present — User B must pay to unlock.
    expect(
      screen.getByRole("button", { name: /Reveal Explanation/i }),
    ).toBeInTheDocument();

    // Cleanup.
    sessionStorage.removeItem(userASessionKey);
  });
});

describe("render-time identity guard", () => {
  it("wipes unlockedMap and rationalesMap immediately when userId changes", async () => {
    const user = userEvent.setup();

    // User A owns q1 and its rationale is available.
    authAs("user-a");
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockResolvedValue({ rationale: "User A rationale text" });

    const { rerender } = renderHub();

    // Wait for entitlement + rationale fetches to settle.
    await waitFor(() => expect(mockRationale).toHaveBeenCalledTimes(1));

    // Answer the question so the rationale section renders.
    await answerQuestion(user);

    // User A's rationale is visible.
    await waitFor(() =>
      expect(screen.getByText("User A rationale text")).toBeInTheDocument(),
    );

    // The "Reveal Explanation" *button* must NOT be present while rationale is shown.
    expect(
      screen.queryByRole("button", { name: /Reveal Explanation/i }),
    ).not.toBeInTheDocument();

    // ── Account switch: User B logs in ──────────────────────────────────────
    authAs("user-b");
    mockEntitlement.mockResolvedValue({ owned: false });

    act(() => {
      rerender(
        <MemoryRouter>
          <ClinicalHubPage config={CONFIG} />
        </MemoryRouter>,
      );
    });

    // User A's rationale text must disappear immediately — not even one frame.
    expect(screen.queryByText("User A rationale text")).not.toBeInTheDocument();

    // The "Full Rationale" section heading must be gone.
    expect(queryRationaleHeading()).toBeUndefined();

    // The "Reveal Explanation" button must reappear (question is still answered).
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Reveal Explanation/i }),
      ).toBeInTheDocument(),
    );
  });

  it("hides paid content when the user logs out (userId becomes null)", async () => {
    const user = userEvent.setup();

    authAs("user-a");
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockResolvedValue({ rationale: "Sensitive rationale" });

    const { rerender } = renderHub();

    await waitFor(() => expect(mockRationale).toHaveBeenCalledTimes(1));
    await answerQuestion(user);

    await waitFor(() =>
      expect(screen.getByText("Sensitive rationale")).toBeInTheDocument(),
    );

    // ── Logout ──────────────────────────────────────────────────────────────
    authAs(null);

    act(() => {
      rerender(
        <MemoryRouter>
          <ClinicalHubPage config={CONFIG} />
        </MemoryRouter>,
      );
    });

    expect(screen.queryByText("Sensitive rationale")).not.toBeInTheDocument();
    expect(queryRationaleHeading()).toBeUndefined();
  });
});

describe("in-flight fetch guard", () => {
  it("drops a rationale fetch result that resolves after userId changes to User B", async () => {
    const user = userEvent.setup();

    // Entitlement resolves immediately; rationale is held back.
    let resolveRationale!: (v: { rationale: string }) => void;
    const rationalePromise = new Promise<{ rationale: string }>((res) => {
      resolveRationale = res;
    });

    authAs("user-a");
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockReturnValue(rationalePromise);

    const { rerender } = renderHub();

    // Wait for entitlement to finish and the rationale fetch to start.
    await waitFor(() => expect(mockRationale).toHaveBeenCalledTimes(1));

    // Answer the question so the rationale section would render if unlocked.
    await answerQuestion(user);

    // paidState shows User A as owner with q1 unlocked, but rationale text not
    // yet fetched. The rationale heading should appear with a spinner.
    await waitFor(() => expect(queryRationaleHeading()).toBeDefined());

    // ── Account switch BEFORE the rationale fetch resolves ──────────────────
    authAs("user-b");
    mockEntitlement.mockResolvedValue({ owned: false });

    act(() => {
      rerender(
        <MemoryRouter>
          <ClinicalHubPage config={CONFIG} />
        </MemoryRouter>,
      );
    });

    // paidState resets: User B owns nothing, so no rationale section renders.
    expect(queryRationaleHeading()).toBeUndefined();

    // Now resolve User A's in-flight rationale fetch.
    act(() => {
      resolveRationale({ rationale: "Leaked User A rationale" });
    });

    // Allow React to process any resulting state updates.
    await new Promise((r) => setTimeout(r, 50));

    // User A's rationale must never appear for User B.
    expect(screen.queryByText("Leaked User A rationale")).not.toBeInTheDocument();
    expect(queryRationaleHeading()).toBeUndefined();
  });

  it("drops entitlement results that arrive after userId changes", async () => {
    // Entitlement is slow — resolves after the account switch.
    let resolveEntitlement!: (v: { owned: boolean }) => void;
    const entitlementPromise = new Promise<{ owned: boolean }>((res) => {
      resolveEntitlement = res;
    });

    authAs("user-a");
    mockEntitlement.mockReturnValue(entitlementPromise);
    mockRationale.mockResolvedValue({ rationale: "Should not appear" });

    const { rerender } = renderHub();

    // Confirm the entitlement fetch was kicked off.
    await waitFor(() => expect(mockEntitlement).toHaveBeenCalled());

    // Switch to User B before entitlement resolves.
    authAs("user-b");
    // User B's own entitlement check — immediate, not owned.
    mockEntitlement.mockResolvedValue({ owned: false });

    act(() => {
      rerender(
        <MemoryRouter>
          <ClinicalHubPage config={CONFIG} />
        </MemoryRouter>,
      );
    });

    // Resolve User A's entitlement as owned — the result should be discarded.
    act(() => {
      resolveEntitlement({ owned: true });
    });

    await new Promise((r) => setTimeout(r, 50));

    // No rationale text must be visible; User A's entitlement result was dropped.
    expect(screen.queryByText("Should not appear")).not.toBeInTheDocument();
    expect(queryRationaleHeading()).toBeUndefined();
  });
});
