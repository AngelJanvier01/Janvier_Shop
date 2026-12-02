import { expect, test } from "@playwright/test";

test("el registro comercial comunica la misma exclusión en HTML y headers", async ({
  page
}) => {
  const response = await page.goto("/suministro/registro");
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex.*nofollow/
  );
});
