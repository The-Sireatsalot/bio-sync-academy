import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Layout from "./Layout";

vi.mock("./Navbar", () => ({ default: () => null }));
vi.mock("../maia/MaiaFloatingWindow", () => ({ default: () => null }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: undefined }) }));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}));
vi.mock("../../lib/api", () => ({ api: { review: { summary: vi.fn() } } }));
vi.mock("../../lib/pathwayVisibility", () => ({
  PATHWAYS_RELATED_ROUTES: [],
  usePathwaysAvailability: () => ({ canAccessPathways: true }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("footer cheat sheet request link", () => {
  it("opens the shared form safely and sends only the footer-location event", async () => {
    const gtag = vi.fn();
    vi.stubGlobal("gtag", gtag);
    const user = userEvent.setup();
    render(<MemoryRouter><Layout /></MemoryRouter>);

    const link = screen.getByRole("link", { name: "Request a cheat sheet" });
    expect(link).toHaveAttribute("href", "https://forms.gle/FNCVX9ntkMXK8DUh7");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    link.addEventListener("click", (event) => event.preventDefault());
    await user.click(link);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "request_click", { location: "footer" });
  });
});
