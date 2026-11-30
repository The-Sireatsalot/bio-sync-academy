import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ModelsPage from "./ModelsPage";
import { CONTACT_HREF, SUPPORT_EMAIL } from "../lib/contact";
import {
  getHlhsQuoteHref,
  HLHS_DISPLAY_VARIANTS,
  HLHS_MODEL_NAME,
  MODEL_ORDERING_TEXT,
} from "../lib/modelShop";

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(), checkout: vi.fn(), verifyCheckout: vi.fn(), createInquiry: vi.fn(),
}));
vi.mock("../lib/api", () => ({ api: { models: mocks } }));
vi.mock("../components/PageMeta", () => ({ default: () => null }));

function renderPage(path = "/models") {
  return render(<MemoryRouter initialEntries={[path]}><ModelsPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("FEATURE_MODEL_INQUIRIES", "false");
  mocks.getConfig.mockResolvedValue({
    catalogVersion: "a".repeat(64),
    shippingPolicyText: "Free shipping within the contiguous United States (the 48 states and Washington, DC). We do not currently ship outside the contiguous U.S.",
    variants: [
      { id: "small-no-stand", name: "Small, no stand", unitAmount: 14900 },
      { id: "life-size-no-stand", name: "Life-size, no stand", unitAmount: 29900 },
      { id: "life-size-engraved-stand", name: "Life-size, with engraved wood stand", unitAmount: 39900 },
    ],
  });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe("quote-only public Models page", () => {
  it("keeps all three versions, sizes and informational list prices", async () => {
    renderPage();
    expect(await screen.findByTestId("price-small-no-stand")).toHaveTextContent("Small, no stand: $149");
    expect(screen.getByTestId("price-life-size-no-stand")).toHaveTextContent("Life-size, no stand: $299");
    expect(screen.getByTestId("price-life-size-engraved-stand")).toHaveTextContent("Life-size, with engraved wood stand: $399");
    expect(screen.getAllByText("VERSIONS — LIST PRICES")).toHaveLength(2);
    expect(screen.getByText(/about 3 x 2.5 x 2.5 inches/)).toBeInTheDocument();
    expect(screen.getByText(/about 5 x 4.5 x 4 inches/)).toBeInTheDocument();
    expect(screen.getByText(/about 10 x 5.5 x 6 inches/)).toBeInTheDocument();
    expect(screen.getByTestId("text-model-ordering").textContent).toBe(MODEL_ORDERING_TEXT);
    fireEvent.click(screen.getByTestId("radio-life-size-engraved-stand"));
    expect(screen.getByTestId("radio-life-size-engraved-stand")).toBeChecked();
    expect(mocks.checkout).not.toHaveBeenCalled();
  });

  it("opens a quote email to the configured public address with the exact subject and requested fields", () => {
    renderPage();
    const href = screen.getByTestId("link-request-quote").getAttribute("href")!;
    const url = new URL(href);
    expect(url.protocol).toBe("mailto:");
    expect(url.pathname).toBe(SUPPORT_EMAIL);
    expect(url.searchParams.get("subject")).toBe("Quote request: Turner Syndrome Heart Model");
    expect(url.searchParams.get("body")).toBe("Organization:\nYour role:\nWhich version:\nQuantity:\nNeeded-by date:\nShipping state:");
    expect(screen.getByRole("link", { name: SUPPORT_EMAIL })).toHaveAttribute("href", CONTACT_HREF);
    expect(screen.getByText(/Questions\? Contact/)).toHaveTextContent(SUPPORT_EMAIL);
  });

  it.each([false, true])("keeps Turner quote-only and inquiry forms off with DEV=%s and flag off", async dev => {
    vi.stubEnv("DEV", dev);
    renderPage("/models?session_id=cs_test_old&checkout=success");
    await screen.findByTestId("price-small-no-stand");
    expect(document.body.textContent).not.toMatch(/request form|school quote request|2 to 3 weeks|free shipping|Continue ·|Payment verified/i);
    expect(screen.queryByTestId("button-checkout")).not.toBeInTheDocument();
    expect(document.querySelector("form")).toBeNull();
    expect(mocks.checkout).not.toHaveBeenCalled();
    expect(mocks.verifyCheckout).not.toHaveBeenCalled();
    expect(mocks.createInquiry).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("endgameenhancements.com");
  });

  it("keeps the gallery, anatomical facts, how-it-is-made copy and safety notices", () => {
    renderPage();
    expect(screen.getByTestId("img-model-gallery-1")).toHaveAttribute("src", "/images/models/turner-heart-sections-on-base.jpg");
    expect(screen.getByTestId("img-model-gallery-2")).toHaveAttribute("src", "/images/models/turner-heart-sections-laid-out.jpg");
    expect(screen.getByTestId("img-model-gallery-3")).toHaveAttribute("src", "/images/models/turner-heart-assembled-on-base.jpg");
    expect(screen.getByTestId("list-model-details")).toHaveTextContent("Bicuspid aortic valve (right-left cusp fusion)");
    expect(screen.getByTestId("list-model-details")).toHaveTextContent("Qp:Qs of 1.37:1");
    expect(screen.getByText(/Resin-printed, hand-finished and clear-coated/)).toBeInTheDocument();
    expect(screen.getByTestId("text-model-attribution")).toHaveTextContent("public-domain (CC0)");
    expect(screen.getByTestId("text-model-attribution")).toHaveTextContent("not endorsed by or affiliated with the NIH");
    expect(screen.getByTestId("text-disclaimer")).toHaveTextContent("not a medical device");
    expect(screen.getByTestId("text-disclaimer")).toHaveTextContent("contains small parts");
    expect(screen.getByTestId("text-disclaimer")).toHaveTextContent("ages 18 and up");
  });

  it("loads the unchanged video only after tapping the facade", () => {
    renderPage();
    expect(screen.queryByTestId("iframe-model-video")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    expect(screen.getByTestId("iframe-model-video")).toHaveAttribute("src", "https://www.youtube.com/embed/Zy2J5kW-d5k");
  });

  it("shows the three selectable HLHS versions with only supplied size details", async () => {
    renderPage();
    await screen.findByTestId("price-small-no-stand");
    expect(screen.getByTestId("text-hlhs-title")).toHaveTextContent(HLHS_MODEL_NAME);
    expect(screen.getByTestId("text-hlhs-description")).toHaveTextContent(
      "A two-part, 3D-printed model of hypoplastic left heart syndrome after the Fontan procedure.",
    );
    expect(screen.getByTestId("text-hlhs-intended-use")).toHaveTextContent(
      "Educational model only. Not for diagnosis or treatment decisions.",
    );
    expect(screen.getAllByText("VERSIONS — LIST PRICES")).toHaveLength(2);
    expect(screen.getByTestId("price-hlhs-life-size-engraved-stand")).toHaveTextContent("Life-size, engraved stand: $399");
    expect(screen.getByTestId("option-hlhs-life-size-engraved-stand")).toHaveTextContent(
      "Size: 9 in wide x 7.5 in tall x 5.5 in deep (about 229 x 191 x 140 mm); weight: 2 lb (about 0.9 kg). Includes engraved base.",
    );
    expect(screen.getByTestId("price-hlhs-life-size-no-stand")).toHaveTextContent("Life-size, no stand: $299");
    expect(screen.getByTestId("option-hlhs-life-size-no-stand")).toHaveTextContent("Same model, without the engraved base");
    expect(screen.getByTestId("option-hlhs-life-size-no-stand")).not.toHaveTextContent(/size:|weight:/i);
    expect(screen.getByTestId("price-hlhs-small-no-stand")).toHaveTextContent("Small, no stand: $149");
    expect(screen.getByTestId("option-hlhs-small-no-stand")).toHaveTextContent("Reduced-scale version");
    expect(screen.getByTestId("option-hlhs-small-no-stand")).not.toHaveTextContent(/size:|weight:/i);
    expect(screen.getByTestId("radio-hlhs-life-size-no-stand")).toBeChecked();
    expect(screen.queryByTestId("button-checkout")).not.toBeInTheDocument();
  });

  it.each(HLHS_DISPLAY_VARIANTS)(
    "builds a quote email for the selected HLHS version: $name",
    (variant) => {
      renderPage();
      fireEvent.click(screen.getByTestId(`radio-hlhs-${variant.id}`));

      const href = screen.getByTestId("link-hlhs-request-quote").getAttribute("href")!;
      const url = new URL(href);
      const price = `$${variant.unitAmount / 100}`;
      expect(url.protocol).toBe("mailto:");
      expect(url.pathname).toBe(SUPPORT_EMAIL);
      expect(url.searchParams.get("subject")).toBe(
        `Quote request: ${HLHS_MODEL_NAME} — ${variant.name} (${price})`,
      );
      expect(url.searchParams.get("body")).toBe(
        `Model: ${HLHS_MODEL_NAME}\nSelected option: ${variant.name}\nList price: ${price}\nOrganization:\nYour role:\nQuantity:\nNeeded-by date:\nShipping state:`,
      );
      expect(getHlhsQuoteHref(variant.id)).toBe(href);
      expect(screen.queryByTestId("button-checkout")).not.toBeInTheDocument();
    },
  );

  it("links the exact NIH credit and opens the requested Etsy shop safely", () => {
    renderPage();
    expect(screen.getByTestId("text-hlhs-attribution")).toHaveTextContent(
      "Kevin Gralewski. Hypoplastic Left Heart Syndrome s/p Fontan [3D model]. Version 2. NIH 3D. Published March 6, 2023.",
    );
    const nihLink = screen.getByRole("link", { name: "https://3d.nih.gov/entries/3DPX-001296" });
    expect(nihLink).toHaveAttribute("href", "https://3d.nih.gov/entries/3DPX-001296");
    const etsyLink = screen.getByRole("link", { name: "Also on Etsy" });
    expect(etsyLink).toHaveAttribute("href", "https://www.etsy.com/shop/BiosyncAcademy");
    expect(etsyLink).toHaveAttribute("target", "_blank");
    expect(etsyLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows three descriptive HLHS images and delays the vertical YouTube player until clicked", () => {
    renderPage();
    expect(screen.getByTestId("img-hlhs-gallery-1")).toHaveAttribute("src", "/images/models/hlhs-fontan-sections-on-base.jpg");
    expect(screen.getByTestId("img-hlhs-gallery-1")).toHaveAttribute(
      "alt",
      "Two sections of the hypoplastic left heart syndrome model on its engraved wooden base.",
    );
    expect(screen.getByTestId("img-hlhs-gallery-2")).toHaveAttribute(
      "alt",
      "Exterior of the two-part HLHS s/p Fontan heart model held in hand.",
    );
    expect(screen.getByTestId("img-hlhs-gallery-3")).toHaveAttribute(
      "alt",
      "Open interior of the two-part HLHS s/p Fontan heart model showing internal anatomy.",
    );
    expect(screen.queryByTestId("iframe-hlhs-model-video")).not.toBeInTheDocument();
    expect(screen.getByTestId("button-load-hlhs-video")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play HLHS s/p Fontan model walkthrough" }));
    const iframe = screen.getByTestId("iframe-hlhs-model-video");
    expect(iframe).toHaveAttribute("src", "https://www.youtube.com/embed/BzR0VxCmodQ");
    expect(iframe).toHaveAttribute("title", "HLHS s/p Fontan model walkthrough");
    expect(iframe).toHaveClass("aspect-[9/16]");
  });

  it("still allows a quote when catalog loading fails instead of inventing prices", async () => {
    mocks.getConfig.mockRejectedValue(new Error("unavailable"));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Model version details are unavailable right now.");
    expect(screen.getByTestId("link-request-quote")).toHaveAttribute("href", expect.stringContaining("mailto:"));
    expect(screen.queryByTestId("price-small-no-stand")).not.toBeInTheDocument();
  });

  it("permits the preserved forms only with the explicit development flag", async () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "true");
    renderPage();
    expect(await screen.findByRole("heading", { name: "SCHOOL AND PROGRAM QUOTES" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "REQUEST A DIFFERENT MODEL" })).toBeInTheDocument();
  });

  it("cannot enable forms in a production build even with the flag set", () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("FEATURE_MODEL_INQUIRIES", "true");
    renderPage();
    expect(document.querySelector("form")).toBeNull();
  });
});
