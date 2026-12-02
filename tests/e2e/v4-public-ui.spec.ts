import { expect, test } from "@playwright/test";

for (const width of [320, 360, 390, 768, 1280, 1920]) {
  for (const theme of ["neutral", "night"]) {
    test(
      "registro comercial conserva espacio y foco a " + width + " px en " + theme,
      async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.addInitScript(
          (value) => localStorage.setItem("janvier-theme", value),
          theme
        );
        await page.goto("/suministro/registro");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const step = page.locator("fieldset:not([hidden])");
        await step.getByRole("button", { name: "CONTINUAR" }).click();
        await expect(step.getByLabel("NOMBRE COMPLETO")).toBeFocused();
        await step.getByLabel("NOMBRE COMPLETO").fill("Persona de prueba");
        await step.getByLabel("CORREO CORPORATIVO").fill("registro@example.test");
        await step.getByLabel("TELÉFONO").fill("4921234567");
        await step.getByRole("button", { name: "CONTINUAR" }).press("Enter");

        const legend = step.locator("legend");
        const help = step.locator(":scope > p");
        await expect(legend).toContainText("02");
        await expect(legend).toBeFocused();
        for (const zoom of [1, 1.3]) {
          await page.evaluate((value) => {
            document.documentElement.style.zoom = String(value);
          }, zoom);
          const separation = await step.evaluate((element) => {
            const legendBottom = element
              .querySelector("legend")!
              .getBoundingClientRect().bottom;
            const paragraphTop = element.querySelector("p")!.getBoundingClientRect().top;
            return paragraphTop - legendBottom;
          });
          expect(separation).toBeGreaterThanOrEqual(0);
          const overflow = await page.evaluate(
            () =>
              document.documentElement.scrollWidth - document.documentElement.clientWidth
          );
          expect(overflow).toBeLessThanOrEqual(1);
          await expect(help).toBeVisible();
        }
        await page.evaluate(() => {
          document.documentElement.style.zoom = "1";
        });

        await step.getByRole("checkbox", { name: /compro como persona/i }).check();
        await expect(
          step.getByRole("textbox", { name: "EMPRESA", exact: true })
        ).toBeDisabled();
        const volume = step.getByLabel("VOLUMEN DE COMPRA ESTIMADO");
        await volume.selectOption({ index: 1 });
        await step.getByRole("button", { name: "CONTINUAR" }).press("Enter");
        await expect(legend).toContainText("03");
        await expect(legend).toBeFocused();
        await expect(legend).toBeInViewport();
        await step.getByRole("button", { name: "SOLICITAR ACCESO" }).press("Enter");
        await expect(step.getByRole("checkbox", { name: /acepto/i })).toBeFocused();
        await step.getByRole("button", { name: "VOLVER" }).press("Enter");
        await expect(legend).toContainText("02");
        await expect(legend).toBeFocused();
      }
    );
  }
}

test("las herramientas y la demostración de Laboratorio se pueden usar", async ({
  page,
  request
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/laboratorio/herramientas");
  await page.getByRole("link", { name: /Calculadora RAID/i }).click();
  await expect(page.getByText("12 TB", { exact: false })).toBeVisible();
  await page.getByLabel("Nivel de RAID").selectOption("10");
  await page.getByLabel("Número de discos").fill("5");
  await expect(page.getByText(/Revisa el número de discos/)).toBeVisible();
  await page.getByLabel("Número de discos").fill("6");
  await expect(page.getByText(/24 TB/)).toBeVisible();

  await page.goto("/laboratorio/experimentos");
  await page.getByRole("link", { name: /Órbitas ASCII/i }).click();
  await expect(page).toHaveURL(/\/laboratorio\/experimentos\/orbitas-ascii$/);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    /Órbitas ASCII/
  );
  await page.getByRole("button", { name: "Reproducir animación" }).click();
  await page.getByRole("button", { name: "Pausar animación" }).click();
  await expect(page.getByRole("button", { name: "Reproducir animación" })).toBeVisible();
  expect(
    (await request.get("/laboratorio/experimentos/fixture-inexistente")).status()
  ).toBe(404);
});

test("Next Image sirve y reutiliza la variante de una imagen local", async ({
  request
}) => {
  const url =
    "/_next/image?url=%2Fbrand%2Fangel_janvier_monogram_black_1600.png&w=256&q=75";
  const first = await request.get(url, { headers: { Accept: "image/webp" } });
  expect(first.status()).toBe(200);
  expect(first.headers()["content-type"]).toMatch(/^image\//);
  expect((await first.body()).length).toBeGreaterThan(0);
  const second = await request.get(url, { headers: { Accept: "image/webp" } });
  expect(second.status()).toBe(200);
  expect(second.headers()["x-nextjs-cache"]).toBe("HIT");
  expect(await second.body()).toEqual(await first.body());
});
