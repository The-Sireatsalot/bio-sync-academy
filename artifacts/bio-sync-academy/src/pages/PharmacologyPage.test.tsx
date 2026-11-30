/**
 * Pharmacology hub — current free content and preserved legacy identity tests
 *
 * PharmacologyPage is a thin config wrapper around ClinicalHubPage.
 * The former paid configuration remains covered separately so other paid
 * ClinicalHubPage consumers retain their identity-isolation guarantees.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import CurrentPharmacologyPage, { legacyPharmacologyConfig, pharmacologyConfig } from "./PharmacologyPage";
import ClinicalHubPage from "../components/ClinicalHubPage";
import { cardiovascularQuestions } from "../data/pharmacologyCardiovascular";

function PharmacologyPage() {
  return <ClinicalHubPage config={legacyPharmacologyConfig} />;
}

// ── Mocks ──────────────────────────────────────────────────────────────────────

const mockUseAuth = vi.fn();
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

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

vi.mock("../components/PageMeta", () => ({ default: () => null }));
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// ── Helpers ────────────────────────────────────────────────────────────────────

function authAs(id: string | null) {
  mockUseAuth.mockReturnValue({
    user: id
      ? { id, name: "User", email: `${id}@test.com`, plan: "pro", avatar: null }
      : null,
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <PharmacologyPage />
    </MemoryRouter>,
  );
}

/**
 * Click the first pharmacology answer option (option B — the correct one for
 * pharm-q1, the lisinopril angioedema question) so the rationale section appears.
 */
async function answerFirstQuestion(user: ReturnType<typeof userEvent.setup>) {
  // pharm-q1 correct answer is "B": "Discontinue lisinopril immediately …"
  const btn = screen.getAllByRole("button").find((b) =>
    b.textContent?.includes("Discontinue lisinopril immediately"),
  );
  if (!btn) throw new Error("Expected answer button not found in PharmacologyPage");
  await user.click(btn);
}

function queryRationaleHeading() {
  return screen.queryAllByText("Full Rationale").find(
    (el) => el.tagName === "P" && el.classList.contains("font-bold"),
  );
}

// ── Setup ──────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  authAs(null);
  mockEntitlement.mockResolvedValue({ owned: false });
  mockRationale.mockResolvedValue({ rationale: "" });
  mockConsume.mockResolvedValue({ alreadyOwned: false });
});

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("Preserved legacy Pharmacology config — identity isolation guard", () => {
  it("wipes paid-content state immediately when the user switches accounts", async () => {
    const user = userEvent.setup();

    // User A owns the rationale for pharm-q1.
    authAs("user-a");
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockResolvedValue({
      rationale: "User A pharmacology rationale text",
    });

    const { rerender } = renderPage();

    // Wait for entitlement + rationale fetches to settle.
    await waitFor(() => expect(mockRationale).toHaveBeenCalled());

    // Answer the first question so the rationale section renders.
    await answerFirstQuestion(user);

    // User A's rationale must be visible.
    await waitFor(() =>
      expect(
        screen.getByText("User A pharmacology rationale text"),
      ).toBeInTheDocument(),
    );

    // The reveal button must not be present while rationale is shown.
    expect(
      screen.queryByRole("button", { name: /Reveal Explanation/i }),
    ).not.toBeInTheDocument();

    // ── Account switch: User B logs in ──────────────────────────────────────
    authAs("user-b");
    mockEntitlement.mockResolvedValue({ owned: false });

    act(() => {
      rerender(
        <MemoryRouter>
          <PharmacologyPage />
        </MemoryRouter>,
      );
    });

    // User A's rationale text must disappear immediately.
    expect(
      screen.queryByText("User A pharmacology rationale text"),
    ).not.toBeInTheDocument();

    // The "Full Rationale" section heading must be gone.
    expect(queryRationaleHeading()).toBeUndefined();

    // The reveal button must reappear (question is still answered, but not unlocked).
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Reveal Explanation/i }),
      ).toBeInTheDocument(),
    );
  });

  it("hides paid content when the user logs out", async () => {
    const user = userEvent.setup();

    authAs("user-a");
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockResolvedValue({
      rationale: "Sensitive pharmacology rationale",
    });

    const { rerender } = renderPage();

    await waitFor(() => expect(mockRationale).toHaveBeenCalled());
    await answerFirstQuestion(user);

    await waitFor(() =>
      expect(
        screen.getByText("Sensitive pharmacology rationale"),
      ).toBeInTheDocument(),
    );

    // ── Logout ──────────────────────────────────────────────────────────────
    authAs(null);

    act(() => {
      rerender(
        <MemoryRouter>
          <PharmacologyPage />
        </MemoryRouter>,
      );
    });

    expect(
      screen.queryByText("Sensitive pharmacology rationale"),
    ).not.toBeInTheDocument();
    expect(queryRationaleHeading()).toBeUndefined();
  });

  it("drops in-flight rationale results that arrive after an account switch", async () => {
    const user = userEvent.setup();

    // Hold the rationale fetch so we can resolve it after the switch.
    let resolveRationale!: (v: { rationale: string }) => void;
    const rationalePromise = new Promise<{ rationale: string }>((res) => {
      resolveRationale = res;
    });

    authAs("user-a");
    mockEntitlement.mockResolvedValue({ owned: true });
    mockRationale.mockReturnValue(rationalePromise);

    const { rerender } = renderPage();

    await waitFor(() => expect(mockRationale).toHaveBeenCalled());

    await answerFirstQuestion(user);

    // paidState shows User A as owner with pharm-q1 unlocked; rationale loading.
    await waitFor(() => expect(queryRationaleHeading()).toBeDefined());

    // ── Account switch BEFORE the rationale resolves ──────────────────────
    authAs("user-b");
    mockEntitlement.mockResolvedValue({ owned: false });

    act(() => {
      rerender(
        <MemoryRouter>
          <PharmacologyPage />
        </MemoryRouter>,
      );
    });

    // State wiped — no rationale section for User B.
    expect(queryRationaleHeading()).toBeUndefined();

    // Resolve User A's in-flight fetch — must be dropped.
    act(() => {
      resolveRationale({ rationale: "Leaked pharmacology rationale" });
    });

    await new Promise((r) => setTimeout(r, 50));

    expect(
      screen.queryByText("Leaked pharmacology rationale"),
    ).not.toBeInTheDocument();
    expect(queryRationaleHeading()).toBeUndefined();
  });
});

afterEach(() => vi.unstubAllGlobals());

function renderCurrentPage() {
  return render(<MemoryRouter><CurrentPharmacologyPage /></MemoryRouter>);
}

describe("PharmacologyPage — cardiovascular content and free rationales", () => {
  it("shows five sheets in the requested order, exact hero copy, and NCLEX metadata", () => {
    renderCurrentPage();
    const links = screen.getAllByRole("link", { name: "Download PDF" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/cheatsheets/ACE_Inhibitors__ARBs_Cheat_Sheet.pdf",
      "/cheatsheets/Beta_Blockers_Cheat_Sheet.pdf",
      "/cheatsheets/Calcium_Channel_Blockers_Cheat_Sheet.pdf",
      "/cheatsheets/Loop__Thiazide_Diuretics_Cheat_Sheet.pdf",
      "/cheatsheets/Potassium-Sparing_Diuretics_Cheat_Sheet.pdf",
    ]);
    for (const link of links) expect(link).toHaveAttribute("download");
    expect(screen.getByText("5 downloadable cardiovascular pharmacology cheat sheets")).toBeInTheDocument();
    expect(screen.getByText("5 NCLEX-style practice questions, one per cheat sheet.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /NCLEX Practice Questions/ })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NGN|token/i);
    expect(document.body.textContent).not.toContain("High-Alert Meds & Antidotes");
    expect(pharmacologyConfig.metaDescription).toContain("NCLEX-style");
    expect(pharmacologyConfig.metaDescription).not.toMatch(/NGN|token/i);
  });

  it.each([null, "signed-in-user"])("shows each supplied rationale after answering, without credit API calls (user: %s)", async (id) => {
    authAs(id);
    const user = userEvent.setup();
    renderCurrentPage();
    expect(screen.queryByText("Full Rationale")).not.toBeInTheDocument();
    for (const question of cardiovascularQuestions) {
      expect(screen.queryByText(question.rationale!)).not.toBeInTheDocument();
      const option = question.options.find((item) => item.letter === "B")!;
      const button = screen.getAllByRole("button").find((item) => item.textContent?.includes(option.text))!;
      await user.click(button);
      expect(screen.getByText(question.rationale!)).toBeInTheDocument();
    }
    expect(screen.getByText("You scored 5 / 5")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reveal Explanation/ })).not.toBeInTheDocument();
    expect(mockConsume).not.toHaveBeenCalled();
    expect(mockEntitlement).not.toHaveBeenCalled();
    expect(mockRationale).not.toHaveBeenCalled();
  });

  it("shows a free rationale for a wrong answer and keeps public content available across account changes", async () => {
    authAs("user-a");
    const user = userEvent.setup();
    const { rerender } = renderCurrentPage();
    const first = cardiovascularQuestions[0];
    await user.click(screen.getByRole("button", { name: /Reassure her that ARBs are safe/ }));
    expect(screen.getByText(first.rationale!)).toBeInTheDocument();
    authAs("user-b");
    rerender(<MemoryRouter><CurrentPharmacologyPage /></MemoryRouter>);
    expect(screen.getByText(first.rationale!)).toBeInTheDocument();
    authAs(null);
    rerender(<MemoryRouter><CurrentPharmacologyPage /></MemoryRouter>);
    expect(screen.getByText(first.rationale!)).toBeInTheDocument();
    expect(mockConsume).not.toHaveBeenCalled();
    expect(mockEntitlement).not.toHaveBeenCalled();
    expect(mockRationale).not.toHaveBeenCalled();
  });

  it("sends exactly one sheet-only GA event for each PDF click", async () => {
    const gtag = vi.fn();
    vi.stubGlobal("gtag", gtag);
    const user = userEvent.setup();
    renderCurrentPage();
    const links = screen.getAllByRole("link", { name: "Download PDF" });
    for (const link of links) {
      // Stop jsdom navigation only; the app's click handler still runs.
      link.addEventListener("click", (event) => event.preventDefault());
      await user.click(link);
    }
    expect(gtag.mock.calls).toEqual([
      ["event", "cheat_sheet_download", { sheet: "ace-inhibitors-arbs" }],
      ["event", "cheat_sheet_download", { sheet: "beta-blockers" }],
      ["event", "cheat_sheet_download", { sheet: "calcium-channel-blockers" }],
      ["event", "cheat_sheet_download", { sheet: "loop-thiazide-diuretics" }],
      ["event", "cheat_sheet_download", { sheet: "potassium-sparing-diuretics" }],
    ]);
  });

  it("leaves downloads available when GA is missing or throws", () => {
    const sheet = pharmacologyConfig.cheatSheets[0];
    vi.stubGlobal("gtag", undefined);
    expect(() => pharmacologyConfig.onCheatSheetDownload!(sheet)).not.toThrow();
    vi.stubGlobal("gtag", () => { throw new Error("tag unavailable"); });
    expect(() => pharmacologyConfig.onCheatSheetDownload!(sheet)).not.toThrow();
    renderCurrentPage();
    expect(screen.getAllByRole("link", { name: "Download PDF" })[0]).toHaveAttribute("download");
  });
});
