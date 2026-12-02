import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  MercadoPagoOrderPayload,
  MercadoPagoOrderResponse
} from "@/lib/commerce/mercado-pago";

const fake = vi.hoisted(() => ({
  customer: vi.fn(),
  create: vi.fn<(order: MercadoPagoOrderPayload) => Promise<MercadoPagoOrderResponse>>(),
  get: vi.fn<(id: string) => Promise<MercadoPagoOrderResponse>>()
}));

vi.mock("@/lib/auth/current-customer", () => ({ getCurrentCustomer: fake.customer }));
vi.mock("@/lib/commerce/mercado-pago", async (original) => ({
  ...(await original<typeof import("@/lib/commerce/mercado-pago")>()),
  createMercadoPagoOrder: fake.create,
  getMercadoPagoOrder: fake.get,
  getMercadoPagoCredentialEnvironment: () => "sandbox",
  getMercadoPagoWebhookSecret: () => "synthetic-webhook-fixture"
}));

import { POST as checkout } from "@/app/api/commerce/payments/mercado-pago/route";
import { POST as webhook } from "@/app/api/webhooks/mercado-pago/route";
import { database } from "@/lib/database";

const fixtureDatabase =
  process.env.JANVIER_PAYMENT_FIXTURES === "1" &&
  /^postgres(?:ql)?:\/\/[^@]+@127\.0\.0\.1:\d+\/janvier_v4_test(?:\?|$)/.test(
    process.env.DATABASE_URL ?? ""
  );

async function orderFixture() {
  const suffix = randomUUID().slice(0, 8);
  const email = "payment-" + suffix + "@example.test";
  const owner = await database.adminUser.findFirstOrThrow({ select: { id: true } });
  const account = await database.customerAccount.create({
    data: {
      companyName: "Comercio de prueba",
      contactName: "Cuenta de prueba",
      status: "APPROVED",
      users: { create: { email, name: "Cuenta de prueba", isActive: true } }
    },
    include: { users: true }
  });
  const customer = account.users[0]!;
  fake.customer.mockResolvedValue({ id: customer.id, accountId: account.id, email });
  const product = await database.product.create({
    data: {
      category: "Pruebas",
      createdById: owner.id,
      description: "Artículo ficticio",
      name: "Artículo ficticio",
      sku: "PAY-" + suffix,
      slug: "payment-fixture-" + suffix
    }
  });
  return database.commerceOrder.create({
    data: {
      accountId: account.id,
      reference: "PED-FIXTURE-" + suffix,
      status: "CONFIRMED",
      requestedById: customer.id,
      items: {
        create: {
          productId: product.id,
          quantity: 1,
          snapshotName: product.name,
          snapshotSku: product.sku,
          snapshotUnitPriceWithTax: 400
        }
      }
    }
  });
}

function checkoutRequest(reference: string) {
  return new Request("http://localhost/api/commerce/payments/mercado-pago", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      installments: 1,
      orderReference: reference,
      paymentMethodId: "visa",
      paymentMethodType: "credit_card",
      token: "synthetic-card-token-never-sent"
    })
  });
}

function providerFixture(status: string) {
  const id = "fixture-" + randomUUID();
  return async (order: MercadoPagoOrderPayload) => ({
    id,
    status,
    statusDetail: null,
    totalAmount: order.amount,
    currency: "MXN",
    externalReference: order.externalReference
  });
}

function webhookRequest(providerId: string, notificationId: string) {
  const requestId = "fixture-request-" + notificationId;
  const ts = String(Math.floor(Date.now() / 1000));
  const digest = createHmac("sha256", "synthetic-webhook-fixture")
    .update("id:" + providerId + ";request-id:" + requestId + ";ts:" + ts + ";")
    .digest("hex");
  return new Request("http://localhost/api/webhooks/mercado-pago?data.id=" + providerId, {
    method: "POST",
    headers: { "x-request-id": requestId, "x-signature": "ts=" + ts + ",v1=" + digest },
    body: JSON.stringify({ id: notificationId, type: "order", action: "order.updated" })
  });
}

describe.skipIf(!fixtureDatabase)(
  "payment orchestration on a disposable PostgreSQL",
  () => {
    beforeAll(async () => {
      await database.commercePaymentConfiguration.upsert({
        where: { installationKey: "default" },
        create: {
          paymentsEnabled: true,
          mercadoPagoEnabled: true,
          mercadoPagoSandbox: true,
          speiEnabled: true
        },
        update: {
          paymentsEnabled: true,
          mercadoPagoEnabled: true,
          mercadoPagoSandbox: true,
          speiEnabled: true
        }
      });
    });
    beforeEach(() => {
      fake.create.mockReset().mockImplementation(providerFixture("pending"));
      fake.get.mockReset();
    });
    afterAll(async () => {
      await database.commercePaymentConfiguration.update({
        where: { installationKey: "default" },
        data: { paymentsEnabled: false, mercadoPagoEnabled: false, speiEnabled: false }
      });
      await database.$disconnect();
    });

    it("allows only one simultaneous card attempt and keeps a delayed response pending", async () => {
      const order = await orderFixture();
      fake.get.mockRejectedValueOnce(new Error("simulated verification timeout"));
      const responses = await Promise.all([
        checkout(checkoutRequest(order.reference)),
        checkout(checkoutRequest(order.reference))
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([202, 409]);
      expect(fake.create).toHaveBeenCalledTimes(1);
      const attempts = await database.commercePayment.findMany({
        where: { orderId: order.id }
      });
      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({
        status: "PENDING",
        providerOrderId: expect.stringMatching(/^fixture-/)
      });
    });

    it("records the current cross-channel behavior with a pending SPEI and a new card attempt", async () => {
      const order = await orderFixture();
      await database.commercePayment.create({
        data: {
          amount: 400,
          accountId: order.accountId,
          orderId: order.id,
          provider: "SPEI",
          idempotencyKey: randomUUID(),
          externalReference: randomUUID(),
          status: "PENDING"
        }
      });
      fake.get.mockRejectedValueOnce(new Error("simulated provider timeout"));
      expect((await checkout(checkoutRequest(order.reference))).status).toBe(202);
      const attempts = await database.commercePayment.findMany({
        where: { orderId: order.id }
      });
      expect(
        attempts.map(({ provider, status }) => provider + ":" + status).sort()
      ).toEqual(["MERCADO_PAGO:PENDING", "SPEI:PENDING"]);
    });

    it("processes cancellation, ignores a repeat delivery and measures late approval after cancellation", async () => {
      const order = await orderFixture();
      fake.get.mockRejectedValueOnce(new Error("simulated initial response delay"));
      expect((await checkout(checkoutRequest(order.reference))).status).toBe(202);
      const payment = await database.commercePayment.findFirstOrThrow({
        where: { orderId: order.id }
      });
      const providerId = payment.providerOrderId!;
      const verified = {
        id: providerId,
        externalReference: payment.externalReference,
        totalAmount: 400,
        currency: "MXN",
        statusDetail: null
      };
      fake.get.mockResolvedValueOnce({ ...verified, status: "cancelled" });
      const cancellation = randomUUID();
      expect((await webhook(webhookRequest(providerId, cancellation))).status).toBe(200);
      expect((await webhook(webhookRequest(providerId, cancellation))).status).toBe(200);
      expect(fake.get).toHaveBeenCalledTimes(2);
      expect(
        await database.commercePayment.findUnique({ where: { id: payment.id } })
      ).toMatchObject({ status: "CANCELLED" });

      fake.get.mockResolvedValueOnce({
        ...verified,
        status: "processed",
        statusDetail: "accredited"
      });
      expect((await webhook(webhookRequest(providerId, randomUUID()))).status).toBe(200);
      expect(
        await database.commerceOrder.findUnique({ where: { id: order.id } })
      ).toMatchObject({ paymentStatus: "PAID" });
    });
  }
);
