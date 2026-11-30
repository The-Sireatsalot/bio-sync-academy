import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MedSurgPage from "./MedSurgPage";

const {
  mockUseAuth,
  mockEntitlement,
  mockRationale,
  mockConsume,
  mockToastError,
  mockToastSuccess,
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockEntitlement: vi.fn(),
  mockRationale: vi.fn(),
  mockConsume: vi.fn(),
  mockToastError: vi.fn(),
  mockToastSuccess: vi.fn(),
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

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
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <MedSurgPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({
    user: { id: "medsurg-ui-test-user", name: "Test", email: "test@example.com" },
  });
  mockEntitlement.mockResolvedValue({ owned: false });
  mockRationale.mockResolvedValue({ rationale: "Fixture rationale" });
  mockConsume.mockResolvedValue({ alreadyOwned: false });
});

describe("Med-Surg cranial-nerve additions", () => {
  it("keeps the existing six questions and adds the four planned sheets and questions", () => {
    const { container } = renderPage();

    const existingStems = [
      /A nurse is reviewing ABG results for a patient admitted with a narcotic overdose/,
      /A patient with a serum potassium of 6\.4 mEq\/L/,
      /A patient in the ICU has the following rhythm strip/,
      /A nurse is comparing two patients/,
      /A 68-year-old patient arrives in the ED with sudden-onset right-sided facial droop/,
      /A nurse caring for a patient in septic shock notes/,
    ];
    for (const stem of existingStems) expect(screen.getByText(stem)).toBeInTheDocument();

    const newStems = [
      /A nurse is assessing a patient 2 hours after a head injury/,
      /A patient has a new left facial droop and slurred speech after a stroke/,
      /A patient arrives with a new right-sided facial droop/,
      /A nurse asks a patient to stick out the tongue/,
    ];
    for (const stem of newStems) expect(screen.getByText(stem)).toBeInTheDocument();

    const sheetLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>('a[href^="/cheatsheets/"]'),
    );
    expect(sheetLinks).toHaveLength(10);
    for (const filename of [
      "CN1_Twelve_Nerves_at_a_Glance.pdf",
      "CN2_Assessment_How_to_Test.pdf",
      "CN3_Eyes_and_Face_III_IV_V_VI_VII.pdf",
      "CN4_Hearing_Swallowing_Movement_VIII_to_XII.pdf",
    ]) {
      expect(sheetLinks.some((link) => link.getAttribute("href") === `/cheatsheets/${filename}`)).toBe(true);
    }
  });

  it("continues to unlock an existing Med-Surg rationale with its original feature key", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole("button", {
        name: /Respiratory acidosis — administer naloxone and prepare for mechanical ventilation/,
      }),
    );
    await user.click(screen.getByRole("button", { name: /Reveal Explanation/i }));

    await waitFor(() =>
      expect(mockConsume).toHaveBeenCalledWith("medsurg-explanation-ms-q1"),
    );
    await waitFor(() =>
      expect(mockRationale).toHaveBeenCalledWith("medsurg-explanation-ms-q1"),
    );
  });

  it("shows the existing not-enough-credits message for a new rationale", async () => {
    const user = userEvent.setup();
    mockConsume.mockRejectedValue(
      new Error(JSON.stringify({ creditsNeeded: 1, creditsAvailable: 0 })),
    );
    renderPage();

    await user.click(
      screen.getByRole("button", {
        name: /CN III \(oculomotor\); notify the provider immediately/,
      }),
    );
    await user.click(screen.getByRole("button", { name: /Reveal Explanation/i }));

    await waitFor(() =>
      expect(mockConsume).toHaveBeenCalledWith("medsurg-explanation-ms-q7"),
    );
    await waitFor(() => expect(mockToastError).toHaveBeenCalled());
    expect(JSON.stringify(mockToastError.mock.calls.at(-1)?.[0])).toContain(
      "Not enough credits — need",
    );
    expect(JSON.stringify(mockToastError.mock.calls.at(-1)?.[0])).toContain(
      "Top up",
    );
    expect(mockRationale).not.toHaveBeenCalled();
  });
});
