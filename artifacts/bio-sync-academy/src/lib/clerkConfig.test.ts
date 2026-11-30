import { beforeEach, describe, expect, it, vi } from "vitest";

const publishableKeyFromHost = vi.hoisted(() => vi.fn());

vi.mock("@clerk/react/internal", () => ({ publishableKeyFromHost }));

import { resolveClerkPublishableKey } from "./clerkConfig";

describe("Clerk host configuration", () => {
  beforeEach(() => publishableKeyFromHost.mockReset());

  it.each(["preview.example.dev", "academy.example.com"])(
    "resolves the publishable key for %s using the hostname",
    (hostname) => {
      publishableKeyFromHost.mockReturnValue("pk_resolved");

      expect(resolveClerkPublishableKey(hostname, "pk_fallback")).toBe("pk_resolved");
      expect(publishableKeyFromHost).toHaveBeenCalledWith(hostname, "pk_fallback");
    },
  );
});