import { afterEach, beforeEach, expect, it, vi } from "vitest";

const fixtures = vi.hoisted(() => ({ projects: vi.fn(), products: vi.fn() }));
vi.mock("@/lib/database", () => ({
  database: {
    project: { findMany: fixtures.projects },
    product: { findMany: fixtures.products }
  }
}));

import { GET } from "@/app/sitemap.xml/route";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SEARCH_INDEXING_DISABLED", "false");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test");
  fixtures.projects.mockReset().mockResolvedValue([]);
  fixtures.products.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("serializes only public routes and published records, with escaped XML", async () => {
  fixtures.products.mockResolvedValueOnce([
    { slug: "fixture", updatedAt: new Date("2026-01-01") }
  ]);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toContain("application/xml");
  const xml = await response.text();
  expect(xml).toContain("<loc>https://example.test/suministro/catalogo/fixture</loc>");
  expect(xml).not.toMatch(/\/admin|\/propuesta\/|\/cuenta\//);
  expect(fixtures.projects).toHaveBeenCalledWith(
    expect.objectContaining({ where: { isPublic: true } })
  );
  expect(fixtures.products).toHaveBeenCalledWith(
    expect.objectContaining({ where: { status: "PUBLISHED" } })
  );
});

it("reports an unavailable database with a non-cacheable response", async () => {
  fixtures.products.mockRejectedValueOnce(new Error("synthetic private detail"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await GET();
  expect(response.status).toBe(503);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.text()).not.toContain("synthetic private detail");
  expect(log).toHaveBeenCalledWith("JANVIER sitemap unavailable");
});
