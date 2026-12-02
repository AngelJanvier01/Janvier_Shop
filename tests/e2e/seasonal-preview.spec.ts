import { expect, test } from "@playwright/test";

test.skip(
  process.env.SEASONAL_E2E !== "1",
  "Requiere un servidor Next local en desarrollo para la vista previa."
);

test("la bienvenida estacional respeta Escape, movimiento reducido y exclusión de rutas privadas", async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?temporada=preview");
  const greeting = page.getByRole("dialog", { name: "Felices fiestas." });
  await expect(greeting).toBeVisible();
  await expect(greeting.locator("pre span").first()).toHaveCSS("animation-name", "none");
  await greeting.getByRole("checkbox", { name: /no volver/i }).check();
  await page.keyboard.press("Escape");
  await expect(greeting).toHaveCount(0);
  await page.reload();
  await expect(greeting).toHaveCount(0);
  await page.goto("/suministro/registro?temporada=preview");
  await expect(
    page.getByRole("heading", { name: /abre tu cuenta comercial/i })
  ).toBeVisible();
  await expect(page.locator("[data-paused]")).toHaveCount(0);
});
