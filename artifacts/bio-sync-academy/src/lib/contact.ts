// Keep public support addresses and mail links in one place.
export const SUPPORT_EMAIL = "support@biosyncacademy.com";
export const CONTACT_HREF = `mailto:${SUPPORT_EMAIL}`;

export const CHEAT_SHEET_REQUEST_FORM_URL = "https://forms.gle/FNCVX9ntkMXK8DUh7";

export type RequestLinkLocation = "hub" | "footer";

declare global {
  interface Window {
    gtag?: (
      command: "event",
      eventName: string,
      parameters: { location: RequestLinkLocation },
    ) => void;
  }
}

export function trackCheatSheetRequestClick(location: RequestLinkLocation): void {
  if (typeof window === "undefined") return;
  try {
    window.gtag?.("event", "request_click", { location });
  } catch {
    // Analytics failures must not prevent the requested link from opening.
  }
}