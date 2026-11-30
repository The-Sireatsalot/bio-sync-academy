type Destination = {
  shippingAddressCountry?: string | null;
  shippingAddressState?: string | null;
  shippingAddressCity?: string | null;
  shippingAddressLine1?: string | null;
  shippingAddressLine2?: string | null;
  shippingAddressPostalCode?: string | null;
};

const STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
  ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
  NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
} as const;

function normalized(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase().replace(/[.,]/g, "").replace(/\s+/g, " ");
}

/** Pure classification: never changes an address, order, payment, or balance. */
export function getModelShippingReview(destination: Destination) {
  const review = (reason: string) => ({ shippingReviewRequired: true, shippingReviewReason: reason });
  const state = normalized(destination.shippingAddressState);
  const postal = normalized(destination.shippingAddressPostalCode);
  const addressText = [destination.shippingAddressCity, destination.shippingAddressLine1, destination.shippingAddressLine2]
    .map(normalized).join(" ");
  if (["AA", "AE", "AP"].includes(state)
    || /\b(APO|FPO|DPO)\b/.test(addressText)
    || /^(09[0-8]|340|96[2-6])\d{2}(?:-\d{4})?$/.test(postal)) {
    return review("Military APO/FPO/DPO addresses are outside the supported shipping area.");
  }
  if (normalized(destination.shippingAddressCountry) !== "US") {
    return review("Destination is outside the supported US shipping area or cannot be verified.");
  }
  const code = Object.entries(STATES).find(([abbreviation, name]) =>
    state === abbreviation || state === normalized(name)
      || (abbreviation === "DC" && state === "WASHINGTON DC"))?.[0];
  if (code === "AK" || code === "HI") {
    return review(`${STATES[code]} is outside the supported shipping area.`);
  }
  if (!code) return review("State or territory is outside the supported shipping area or cannot be verified.");
  if (!destination.shippingAddressLine1?.trim() || !destination.shippingAddressCity?.trim()
    || !/^\d{5}(?:-\d{4})?$/.test(postal)) {
    return review("Shipping address is incomplete or cannot be verified.");
  }
  // Territorial ZIP ranges must not be disguised as a supported state.
  if (/^(00[6-9]|96799|969|008)/.test(postal)) {
    return review("Territorial addresses are outside the supported shipping area.");
  }
  if (/^(99[5-9]|96[7-8])/.test(postal)) {
    return review("Alaska or Hawaii postal code conflicts with the supported state.");
  }
  return { shippingReviewRequired: false, shippingReviewReason: null };
}
