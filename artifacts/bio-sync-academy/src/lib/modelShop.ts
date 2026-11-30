import { SUPPORT_EMAIL } from "./contact";

export const MODEL_ORDERING_TEXT =
  "Ordering for schools, clinics and practices. We send a quote for each order and an invoice when it ships. Each model is made to order, and we can work with your organization's vendor and purchase order process. Prices shown are list prices; your quote confirms the final price, shipping and timing.";

export const MODEL_QUOTE_HREF = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Quote request: Turner Syndrome Heart Model")}&body=${encodeURIComponent("Organization:\nYour role:\nWhich version:\nQuantity:\nNeeded-by date:\nShipping state:")}`;

export const HLHS_MODEL_NAME = "Hypoplastic Left Heart Syndrome (HLHS) s/p Fontan";
// Display-only for quote requests; move to server config when live checkout is built.
export const HLHS_DISPLAY_VARIANTS = [
  {
    id: "life-size-engraved-stand",
    name: "Life-size, engraved stand",
    unitAmount: 39900,
    description: "Size: 9 in wide x 7.5 in tall x 5.5 in deep (about 229 x 191 x 140 mm); weight: 2 lb (about 0.9 kg). Includes engraved base.",
  },
  {
    id: "life-size-no-stand",
    name: "Life-size, no stand",
    unitAmount: 29900,
    description: "Same model, without the engraved base",
  },
  {
    id: "small-no-stand",
    name: "Small, no stand",
    unitAmount: 14900,
    description: "Reduced-scale version",
  },
] as const;
export const HLHS_ETSY_URL = "https://www.etsy.com/shop/BiosyncAcademy";

export function getHlhsQuoteHref(variantId: typeof HLHS_DISPLAY_VARIANTS[number]["id"]): string {
  const variant = HLHS_DISPLAY_VARIANTS.find(({ id }) => id === variantId);
  if (!variant) throw new Error("Unknown HLHS model version");

  const price = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(variant.unitAmount / 100);
  const subject = `Quote request: ${HLHS_MODEL_NAME} — ${variant.name} (${price})`;
  const body = `Model: ${HLHS_MODEL_NAME}\nSelected option: ${variant.name}\nList price: ${price}\nOrganization:\nYour role:\nQuantity:\nNeeded-by date:\nShipping state:`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** One named flag for forms, Inquiries and their disclosures; production stays off. */
export function areModelInquiriesEnabled(): boolean {
  return import.meta.env.DEV === true && import.meta.env.FEATURE_MODEL_INQUIRIES === "true";
}

export const MODEL_ORDER_DISPATCH_MESSAGE =
  "Each model is printed, finished and assembled by hand after you order. Orders ship within 2 to 3 weeks of payment. You'll get tracking when your order ships.";

export const MODEL_ORDER_REVIEW_MESSAGE =
  "Order needs review — shipping address outside our supported area. We will contact you before production or dispatch. If we are unable to ship to your address, we will refund your payment in full.";

/** Shared confirmation for both model inquiry forms. */
export const MODEL_INQUIRY_CONFIRMATION = "Thanks, we'll reply within 2 business days";

export const INQUIRY_LIMITS = {
  name: 120, organization: 160, role: 120, email: 254, phone: 60,
  requestedAnatomy: 240, teachingUse: 500, notes: 2000, quantityMin: 1, quantityMax: 100,
} as const;
