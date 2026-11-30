import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Link, useLocation } from "react-router-dom";
import LoginGate from "./LoginGate";

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: false, loading: false }),
}));

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}{location.hash}</output>;
}

afterEach(cleanup);

describe("logged-out login-wall click interception", () => {
  function setup(to: string, raw = false) {
    render(<MemoryRouter><LoginGate>
      {raw ? <a href={to}>Destination</a> : <Link to={to}>Destination</Link>}<Location />
    </LoginGate></MemoryRouter>);
    fireEvent.click(screen.getByRole("link", { name: "Destination" }));
  }

  it("lets the Models homepage link navigate with a query and hash", () => {
    setup("/models?source=home#versions");
    expect(screen.getByTestId("location")).toHaveTextContent("/models?source=home#versions");
    expect(screen.queryByText("Create a free account")).not.toBeInTheDocument();
  });

  it.each(["/models/", "/models/anything", "/modelsx", "/models-old", "/MODELS", "/models/../admin", "/other/../models", "/%6dodels", "https://other.example.test/models"])(
    "keeps %s intercepted", to => {
      setup(to, true);
      expect(screen.getByTestId("location").textContent).toBe("/");
      expect(screen.getByText("Create a free account")).toBeInTheDocument();
    },
  );

  it.each(["/pricing", "/privacy", "/terms"])("preserves the existing %s behavior", to => {
    setup(to);
    expect(screen.getByTestId("location").textContent).toBe(to);
  });

  it("does not change the existing homepage interception of a refund link", () => {
    setup("/refund");
    expect(screen.getByTestId("location").textContent).toBe("/");
    expect(screen.getByText("Create a free account")).toBeInTheDocument();
  });
});
