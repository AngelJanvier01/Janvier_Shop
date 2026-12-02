import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security/request-guard", () => ({
  assertRequestRate: vi.fn(async () => null),
  assertSameOriginMutation: vi.fn(() => null)
}));

import { POST } from "@/app/api/catalog/products/[slug]/access-check/route";

describe("public catalog account lookup", () => {
  it("responds identically for any anonymous address without reading it", async () => {
    for (const email of ["active-fixture@example.test", "guest-fixture@example.test"]) {
      const request = new Request("https://example.test/catalog", {
        body: JSON.stringify({ email }),
        method: "POST"
      });
      const response = await POST(request);
      expect(request.bodyUsed).toBe(false);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "GUEST" });
    }
  });
});
