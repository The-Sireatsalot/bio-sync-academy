import { describe, expect, it } from "vitest";
import { CONTACT_HREF, SUPPORT_EMAIL } from "./contact";

describe("public contact configuration", () => {
  it("keeps public mail links pointed at the configured support address", () => {
    expect(SUPPORT_EMAIL).toBe("support@biosyncacademy.com");
    expect(CONTACT_HREF).toBe(`mailto:${SUPPORT_EMAIL}`);
  });
});
