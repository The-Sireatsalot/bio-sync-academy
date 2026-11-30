import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../components/PageMeta", () => ({ default: () => null }));

import HomePage from "./HomePage";

describe("HomePage", () => {
  it("renders the public landing page with every account CTA pointing to sign-in", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Daily NCLEX training that actually makes sense." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What You Get Inside" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "See How It Works" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your NCLEX Cheat Sheet Library" })).toBeInTheDocument();
    expect(screen.getAllByText("Cardiac Medications")).toHaveLength(1);

    const logBackIn = screen.getByRole("link", { name: "Log Back In" });
    expect(logBackIn).toHaveAttribute("href", "/sign-in");
    expect(logBackIn).toHaveClass("border");
    expect(screen.getByRole("link", { name: "Browse our anatomy models (no login needed)" }))
      .toHaveAttribute("href", "/models");

    const ctas = [
      ...screen.getAllByRole("link", { name: /Create Free Account/i }),
      screen.getByRole("link", { name: /Join Free/i }),
      screen.getByRole("link", { name: /Preview Dashboard/i }),
      screen.getByRole("link", { name: /Unlock All Cheat Sheets Free/i }),
    ];
    expect(ctas).toHaveLength(5);
    ctas.forEach((link) => expect(link).toHaveAttribute("href", "/sign-in"));
  });
});