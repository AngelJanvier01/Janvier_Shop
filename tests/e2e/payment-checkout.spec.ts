import { expect, test } from "@playwright/test";

import "dotenv/config";

import {
  createCustomerSession,
  customerSessionCookieName
} from "../../lib/auth/customer-session";
import { getMercadoPagoPublicConfiguration } from "../../lib/commerce/mercado-pago";
import {
  getPaymentConfiguration,
  isPaymentMethodAvailable
} from "../../lib/commerce/payment-core";
import { database } from "../../lib/database";

test("renders the safe checkout for the active Mercado Pago configuration", async ({
  browser
}) => {
  const suffix = `${Date.now()}-${Math.round(Math.random() * 10_000)}`;
  const owner = await database.adminUser.findFirstOrThrow({
    select: { id: true },
    where: { isActive: true, role: { in: ["ADMIN", "OWNER"] } }
  });
  const account = await database.customerAccount.create({
    data: {
      companyName: `CUENTA PAGO QA ${suffix}`,
      contactName: "CLIENTE DE PAGO QA",
      status: "APPROVED",
      users: {
        create: {
          email: `qa-payment-${suffix}@example.test`,
          isActive: true,
          name: "CLIENTE DE PAGO QA"
        }
      }
    },
    include: { users: { select: { id: true } } }
  });
  const product = await database.product.create({
    data: {
      brand: "JANVIER QA",
      category: "PRUEBAS",
      createdById: owner.id,
      description: "Producto temporal para validar el checkout comercial.",
      name: "PRODUCTO DE PAGO QA",
      sku: `QA-PAY-${suffix}`,
      slug: `qa-pay-${suffix}`,
      status: "PUBLISHED"
    },
    select: { id: true }
  });
  const reference = `PED-QA-PAY-${suffix}`;
  const order = await database.commerceOrder.create({
    data: {
      accountId: account.id,
      confirmedAt: new Date(),
      items: {
        create: {
          productId: product.id,
          quantity: 2,
          snapshotName: "PRODUCTO DE PAGO QA",
          snapshotSku: `QA-PAY-${suffix}`,
          snapshotUnitPriceWithTax: 1500
        }
      },
      reference,
      requestedById: account.users[0]!.id,
      status: "CONFIRMED"
    }
  });
  const bank = await database.commerceSpeiBankAccount.create({
    data: {
      alias: `Banco sintético ${suffix}`,
      bankName: "Banco de pruebas",
      beneficiary: "Titular ficticio",
      isActive: false
    }
  });
  const quote = await database.commerceSpeiQuote.create({
    data: {
      accountId: account.id,
      bankAccountId: bank.id,
      bankAccountSnapshot: { bankName: "Banco de pruebas" },
      customerCompanyName: account.companyName,
      customerContactName: account.contactName,
      customerEmail: `qa-payment-${suffix}@example.test`,
      discountAmount: 0,
      discountPercentage: 0,
      expiresAt: new Date(Date.now() + 3600_000),
      orderId: order.id,
      reference: `SPEI-QA-${suffix}`,
      sellerName: "Vendedor ficticio",
      status: "PAYMENT_REPORTED",
      subtotal: 3000,
      total: 3000,
      totalBeforeDiscount: 3000
    }
  });
  const internalNote = `INTERNAL_ONLY_${suffix}`;
  const publicMessage = `CUSTOMER_VISIBLE_${suffix}`;
  const payment = await database.commercePayment.create({
    data: {
      accountId: account.id,
      amount: 3000,
      externalReference: `PAY-QA-${suffix}`,
      idempotencyKey: `IDEM-QA-${suffix}`,
      orderId: order.id,
      provider: "SPEI",
      reviewNotes: internalNote,
      speiQuoteId: quote.id,
      status: "PENDING"
    }
  });
  const session = await createCustomerSession(account.users[0]!.id);
  const paymentConfiguration = await getPaymentConfiguration();
  const mercadoPagoConfiguration = getMercadoPagoPublicConfiguration();
  const expectsMercadoPagoBrick =
    isPaymentMethodAvailable(paymentConfiguration, "MERCADO_PAGO") &&
    mercadoPagoConfiguration.ready;
  const context = await browser.newContext({ viewport: { height: 900, width: 1440 } });
  await context.addCookies([
    {
      domain: new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3001")
        .hostname,
      name: customerSessionCookieName,
      path: "/",
      value: session.token
    }
  ]);
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  try {
    const response = await page.goto(
      `/suministro/pagos/${encodeURIComponent(reference)}`,
      {
        waitUntil: "domcontentloaded"
      }
    );
    const csp = response?.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("https://sdk.mercadopago.com");
    expect(csp).toContain("https://secure-fields.mercadopago.com");
    expect(csp).toContain("https://api.mercadopago.com");
    expect(csp).toContain("https://api-static.mercadopago.com");
    expect(csp).toContain("https://http2.mlstatic.com");
    expect(csp).toContain("https://api.mercadolibre.com");
    expect(csp).toContain("https://www.mercadolibre.com");
    expect(csp).toContain("https://www.mercadolivre.com");
    await expect(
      page.getByRole("heading", { name: "Pago claro, pedido protegido." })
    ).toBeVisible();
    const mercadoPagoMethod = page.locator('[data-method="mercado-pago"]');
    if (expectsMercadoPagoBrick) {
      await expect(
        mercadoPagoMethod.getByText("Tarjeta de crédito o débito")
      ).toBeVisible();
    } else {
      await expect(mercadoPagoMethod.getByText(/pasarela/u)).toBeVisible();
    }
    await expect(page.getByText("$3,000.00").first()).toBeVisible();
    expect(await response?.text()).not.toContain(internalNote);
    await expect(page.getByText(internalNote)).toHaveCount(0);

    await database.commercePayment.update({
      data: { customerMessage: publicMessage },
      where: { id: payment.id }
    });
    const rsc = await context.request.get(
      `/suministro/pagos/${encodeURIComponent(reference)}`,
      { headers: { RSC: "1" } }
    );
    expect(rsc.headers()["content-type"]).toContain("text/x-component");
    const flight = await rsc.text();
    expect(flight).not.toContain(internalNote);
    expect(flight).toContain(publicMessage);
    expect(consoleErrors).toEqual([]);

    await page.setViewportSize({ height: 844, width: 390 });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(publicMessage, { exact: false })).toBeVisible();
    await expect(page.getByText(internalNote)).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
    await database.customerAccount.delete({ where: { id: account.id } });
    await database.commerceSpeiBankAccount.delete({ where: { id: bank.id } });
    await database.product.delete({ where: { id: product.id } });
  }
});
