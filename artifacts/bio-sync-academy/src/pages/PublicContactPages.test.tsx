import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SUPPORT_EMAIL } from "../lib/contact";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";

vi.mock("../components/PageMeta", () => ({ default: () => null }));

describe("public policy contact details", () => {
  it("uses the shared support address on the Refund Policy", () => {
    render(<RefundPage />);
    expect(screen.getByText(new RegExp(`Email ${SUPPORT_EMAIL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} from your account email`)))
      .toBeInTheDocument();
  });

  it("uses the shared support address in the Terms contact section", () => {
    render(
      <MemoryRouter>
        <TermsPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(`For questions about these terms, or to request a refund, contact us at ${SUPPORT_EMAIL}.`))
      .toBeInTheDocument();
  });
});
