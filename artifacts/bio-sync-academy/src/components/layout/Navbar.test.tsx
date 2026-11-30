import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Navbar from "./Navbar";

const auth = vi.hoisted(() => ({ signedIn: false }));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: auth.signedIn,
    user: auth.signedIn ? { name: "Fixture User", plan: "Free", email: "fixture@example.test" } : null,
  }),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: undefined }) }));
vi.mock("../../lib/pathwayVisibility", () => ({
  PATHWAYS_RELATED_ROUTES: [],
  usePathwaysAvailability: () => ({ canAccessPathways: true }),
}));
vi.mock("./GlobalSearch", () => ({
  GlobalSearch: () => null,
  SearchButton: () => <button>Search</button>,
}));

beforeEach(() => { auth.signedIn = false; });

describe("top-level Models navigation", () => {
  it.each([false, true])("shows one direct desktop Models link for signedIn=%s outside Clinical Hubs", signedIn => {
    auth.signedIn = signedIn;
    render(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.getAllByRole("link", { name: "Models" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Models" })).toHaveAttribute("href", "/models");
    fireEvent.click(screen.getByRole("button", { name: "Clinical Hubs" }));
    expect(screen.queryByText("3D Anatomy Models")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Pharmacology Essentials/ }))
      .toHaveAttribute("href", signedIn ? "/pharmacology" : "/sign-in");
  });

  it("includes a standalone Models link and gated destinations in the logged-out mobile menu", () => {
    render(<MemoryRouter><Navbar /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /menu/i }));
    const modelsLinks = screen.getAllByRole("link", { name: "Models" });
    expect(modelsLinks).toHaveLength(2);
    expect(modelsLinks.every(link => link.getAttribute("href") === "/models")).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Clinical Hubs" })[1]);
    expect(screen.getByRole("link", { name: /Pharmacology Essentials/ })).toHaveAttribute("href", "/sign-in");
  });
});
