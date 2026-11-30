import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GlobalSearch } from "./GlobalSearch";

const mockUseAuth = vi.fn();
const mockPathways = vi.fn();
const mockThreads = vi.fn();
const mockDrugs = vi.fn();
const mockFeatures = vi.fn();

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/api", () => ({
  api: {
    config: { features: () => mockFeatures() },
    pathways: { list: () => mockPathways() },
    community: { threads: () => mockThreads() },
    drugs: { list: (query?: string) => mockDrugs(query) },
  },
}));

function renderSearch(onClose = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <GlobalSearch open onClose={onClose} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({ isAuthenticated: true, user: { email: "student@example.com" } });
  mockFeatures.mockResolvedValue({ pathwaysPublic: true });
  mockPathways.mockResolvedValue({ pathways: [] });
  mockThreads.mockResolvedValue([]);
  mockDrugs.mockResolvedValue([]);
});

describe("GlobalSearch", () => {
  it("renders pathway matches from the pathways response envelope after typing", async () => {
    mockPathways.mockResolvedValue({
      pathways: [
        {
          id: "pathway-1",
          title: "Cardiac Pharmacology",
          description: "Learn the essentials of cardiac medications",
          subject: "Pharmacology",
        },
      ],
    });
    mockThreads.mockResolvedValue([
      {
        id: "thread-1",
        title: "Medication question",
        content: "How do you study cardiac medication dosages?",
      },
    ]);

    const user = userEvent.setup();
    const onClose = vi.fn();
    renderSearch(onClose);

    const input = screen.getByRole("textbox");
    await user.type(input, "cardiac");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Cardiac Pharmacology/i })).toBeInTheDocument();
    });
    expect(screen.getByText("Your Pathways")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Medication question/i })).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays usable with malformed optional data and a failed drug lookup", async () => {
    mockPathways.mockResolvedValue({ pathways: null });
    mockThreads.mockResolvedValue(null);
    mockDrugs.mockRejectedValue(new Error("FDA unavailable"));

    const user = userEvent.setup();
    renderSearch();

    const input = screen.getByRole("textbox");
    await user.type(input, "does-not-exist");

    await waitFor(() => {
      const queryText = screen.getByText("does-not-exist");
      expect(queryText.parentElement).toHaveTextContent('No results for "does-not-exist"');
    });
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clear/i })).toBeInTheDocument();
  });

  it("hides pathway and community results and skips their queries while disabled", async () => {
    mockFeatures.mockResolvedValue({ pathwaysPublic: false });
    mockPathways.mockResolvedValue({
      pathways: [{ id: "pathway-hidden", title: "Cardiac pathway", description: "hidden", subject: "cardiac" }],
    });
    mockThreads.mockResolvedValue([
      { id: "thread-hidden", title: "Cardiac community thread", content: "hidden" },
    ]);

    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByRole("textbox"), "cardiac");

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /Cardiac pathway/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Cardiac community thread/i })).not.toBeInTheDocument();
    });
    expect(mockPathways).not.toHaveBeenCalled();
    expect(mockThreads).not.toHaveBeenCalled();
  });
});