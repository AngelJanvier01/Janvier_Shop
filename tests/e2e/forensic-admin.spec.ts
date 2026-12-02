import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { adminSessionCookieName, createAdminSession } from "../../lib/auth/admin-session";
import { database } from "../../lib/database";

const isolated =
  process.env.JANVIER_FORENSIC_DB_TEST === "1" &&
  /^postgresql:\/\/janvier_test:janvier_test_only@127\.0\.0\.1:55484\/janvier_test\?schema=public$/.test(
    process.env.DATABASE_URL ?? ""
  ) &&
  process.env.PLAYWRIGHT_BASE_URL === "http://127.0.0.1:3017";

test("private incident history allows review and denies editors", async ({ browser }) => {
  test.skip(!isolated, "Requires the explicitly isolated forensic test database.");
  const suffix = randomUUID();
  const owner = await database.adminUser.create({
    data: {
      email: `owner-${suffix}@example.test`,
      passwordHash: "fixture-only",
      role: "OWNER"
    }
  });
  const editor = await database.adminUser.create({
    data: {
      email: `editor-${suffix}@example.test`,
      passwordHash: "fixture-only",
      role: "EDITOR"
    }
  });
  const incident = await database.forensicIncident.create({
    data: {
      service: `qa-${suffix}`,
      openedAt: new Date("2026-12-01T22:09:02Z"),
      diagnosis: "OOM_CONFIRMED",
      certainty: "CONFIRMED"
    }
  });
  const ownerSession = await createAdminSession(owner.id);
  const editorSession = await createAdminSession(editor.id);
  const ownerContext = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const editorContext = await browser.newContext();
  try {
    for (const [context, session] of [
      [ownerContext, ownerSession],
      [editorContext, editorSession]
    ] as const) {
      await context.addCookies([
        {
          name: adminSessionCookieName,
          value: session.token,
          domain: "127.0.0.1",
          path: "/"
        }
      ]);
    }
    const page = await ownerContext.newPage();
    await page.goto("/admin/operaciones");
    await expect(
      page.getByRole("heading", { name: "Incidentes operativos" })
    ).toBeVisible();
    const details = page.locator("details").filter({ hasText: incident.service });
    await details.locator("summary").click();
    await expect(details.getByText("OOM_CONFIRMED", { exact: false })).toBeVisible();
    await details.getByLabel("Nota administrativa").fill("Evidencia revisada en prueba");
    await details.getByRole("button", { name: "Marcar revisado y guardar nota" }).click();
    await expect
      .poll(
        async () =>
          (await database.forensicIncident.findUnique({ where: { id: incident.id } }))
            ?.reviewNote
      )
      .toBe("Evidencia revisada en prueba");
    expect(
      (
        await ownerContext.request.get(`/api/admin/operaciones/${incident.id}/informe`)
      ).status()
    ).toBe(200);
    expect(
      (
        await editorContext.request.get(`/api/admin/operaciones/${incident.id}/informe`)
      ).status()
    ).toBe(403);
    await page.getByLabel("Estado").selectOption("recuperados");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page.getByText(incident.service)).toHaveCount(0);
    await page.getByLabel("Estado").selectOption("activos");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page.getByText(incident.service)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    if (process.env.JANVIER_QA_SCREENSHOT)
      await page.screenshot({ path: process.env.JANVIER_QA_SCREENSHOT });
  } finally {
    await ownerContext.close();
    await editorContext.close();
    await database.forensicIncident.delete({ where: { id: incident.id } });
    await database.adminUser.deleteMany({ where: { id: { in: [owner.id, editor.id] } } });
  }
});
