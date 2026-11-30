import { describe, expect, it } from "vitest";
import { ROUTE_META } from "./routeMeta";

describe("build-time route metadata", () => {
  it("omits temporarily hidden pathway and community routes by default", () => {
    for (const path of ["/pathways", "/knowledge-web", "/discovery", "/community", "/marketplace"]) {
      expect(ROUTE_META).not.toHaveProperty(path);
    }
    expect(ROUTE_META).toHaveProperty("/blog");
    expect(ROUTE_META).toHaveProperty("/pricing");
  });
});
