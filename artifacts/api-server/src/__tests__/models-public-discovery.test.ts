import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ROUTE_MANIFEST } from "../routes/manifest";

describe("Models public discovery", () => {
  it("advertises quote-by-email information, not Etsy, forms, prices or checkout", () => {
    const catalog = JSON.parse(readFileSync(new URL("../../../bio-sync-academy/public/.well-known/api-catalog", import.meta.url), "utf8")) as {
      apis: Array<{ routeGroups: Array<{ title: string; description: string; endpoints: unknown[] }> }>;
    };
    const modelGroups = catalog.apis[0].routeGroups.filter(group => /model/i.test(group.title));
    const content = JSON.stringify(modelGroups);
    expect(content).toContain("quote by email");
    expect(content).not.toMatch(/Etsy|inquir|forms/i);
    expect(content).not.toContain("/api/models/checkout");
    expect(content).not.toContain("/api/admin/model-orders");
    expect(content).not.toMatch(/sandbox|test.mode|\$149|\$299|\$399/i);
  });

  it("keeps hidden endpoints in the internal route inventory for coverage checks", () => {
    expect(ROUTE_MANIFEST.flatMap(group => group.endpoints)).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: "/api/models/checkout", publicDiscovery: false }),
      expect.objectContaining({ path: "/api/models/checkout-session", publicDiscovery: false }),
    ]));
    expect(ROUTE_MANIFEST.find(group => group.routerKey === "modelOrdersAdminRouter")?.publicDiscovery).toBe(false);
    expect(ROUTE_MANIFEST.find(group => group.routerKey === "modelInquiriesRouter")?.publicDiscovery).toBe(false);
  });
});
