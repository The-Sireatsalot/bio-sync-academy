import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import PrivacyPage from "./PrivacyPage";
import { SUPPORT_EMAIL } from "../lib/contact";

vi.mock("../components/PageMeta", () => ({ default: () => null }));
afterEach(() => vi.unstubAllEnvs());

describe("Privacy Policy request-form disclosure", () => {
  it("describes the request form in Sections 1 and 4", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "true");
    render(<PrivacyPage />);

    expect(screen.getByText(
      "Request form: the topic you request and, if you choose, your email and whether you are an instructor, collected through Google Forms.",
    )).toBeInTheDocument();
    expect(screen.getByText(/Models inquiry forms:/)).toHaveTextContent(
      "Do not include personal or health information about students or patients.",
    );
    expect(screen.getByText(/Google \(if you sign in with Google, for analytics and fonts, and as the provider of Google Forms for the request information described above\)/))
      .toBeInTheDocument();
    expect(screen.getByText(/Gmail \(for owner notifications about Models inquiries\)/)).toBeInTheDocument();
    expect(screen.getByText(`For privacy questions or requests, contact us at ${SUPPORT_EMAIL}.`)).toBeInTheDocument();
  });

  it.each([false, true])("keeps Google Forms unchanged and explains mailto instead of disabled forms (DEV=%s)", dev => {
    vi.stubEnv("DEV", dev);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "false");
    render(<PrivacyPage />);
    expect(screen.getByText("Request form: the topic you request and, if you choose, your email and whether you are an instructor, collected through Google Forms.")).toBeInTheDocument();
    expect(screen.getByText(/Google \(if you sign in with Google, for analytics and fonts, and as the provider of Google Forms for the request information described above\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Models inquiry forms:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gmail \(for owner notifications about Models inquiries\)/)).not.toBeInTheDocument();
    expect(screen.getByText(/Models quote requests:/)).toHaveTextContent("No Models quote form data is collected on this site.");
  });

  it("does not disclose enabled inquiry forms in production even with the flag set", () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "true");
    render(<PrivacyPage />);
    expect(screen.queryByText(/Models inquiry forms:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gmail \(for owner notifications about Models inquiries\)/)).not.toBeInTheDocument();
  });
});
