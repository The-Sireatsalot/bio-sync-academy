import { describe, expect, it } from "vitest";
import { isAdminEmail } from "./admin";

describe("isAdminEmail", () => {
  it("matches administrator addresses after trimming and lowercasing", () => {
    expect(isAdminEmail(" CHAD.L.LEWIS@ENDGAMEENHANCEMENTS.COM ")).toBe(true);
  });

  it("denies empty and non-administrator addresses", () => {
    expect(isAdminEmail("")).toBe(false);
    expect(isAdminEmail("student@example.com")).toBe(false);
  });
});