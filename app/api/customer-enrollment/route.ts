import { after, NextResponse } from "next/server";

import {
  createCustomerEnrollment,
  customerEnrollmentInput,
  markCustomerVerificationDelivery,
  sendCustomerVerificationEmail,
  verificationEmailDeliveryIsConfigured
} from "@/lib/customer-accounts/enrollment";
import {
  customerDocumentMaxBytes,
  isValidCustomerDocument,
  removeCustomerEnrollmentDocument,
  writeCustomerEnrollmentDocument
} from "@/lib/customer-accounts/documents";
import { database } from "@/lib/database";
import {
  readBoundedFormData,
  readBoundedJson,
  RequestBodyTooLarge
} from "@/lib/security/request-body";
import {
  assertRequestRate,
  assertSameOriginMutation
} from "@/lib/security/request-guard";

const accepted = () =>
  NextResponse.json(
    { ok: true },
    { status: 202, headers: { "Cache-Control": "no-store" } }
  );

export async function POST(request: Request) {
  const originError = assertSameOriginMutation(request);
  if (originError) {
    return originError;
  }

  const ingressLimit = await assertRequestRate(
    request,
    "public",
    "enrollment-ingress",
    60
  );
  if (ingressLimit) return ingressLimit;
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  let formData: FormData | null = null;
  let json: unknown = null;
  try {
    if (contentType.startsWith("multipart/form-data")) {
      formData = await readBoundedFormData(request, customerDocumentMaxBytes + 64 * 1024);
    } else if (contentType.startsWith("application/json")) {
      json = await readBoundedJson(request, 32 * 1024);
    } else {
      return NextResponse.json(
        { error: "Formato de solicitud inválido." },
        { status: 415 }
      );
    }
  } catch (error) {
    const tooLarge = error instanceof RequestBodyTooLarge;
    return NextResponse.json(
      {
        error: tooLarge
          ? "La solicitud supera el tamaño permitido."
          : "No pudimos leer la solicitud."
      },
      { status: tooLarge ? 413 : 400 }
    );
  }
  const document = formData?.get("taxCertificate");
  const payload: unknown = formData
    ? {
        companyName: String(formData.get("companyName") ?? ""),
        contactName: String(formData.get("contactName") ?? ""),
        contactPhone: String(formData.get("contactPhone") ?? ""),
        contactRole: String(formData.get("contactRole") ?? ""),
        email: String(formData.get("email") ?? ""),
        formOpenedAt: Number(formData.get("formOpenedAt")),
        isBusiness: formData.get("isBusiness") === "true",
        purchaseIntent: String(formData.get("purchaseIntent") ?? ""),
        purchaseVolume: String(formData.get("purchaseVolume") ?? ""),
        requiresInvoice: formData.get("requiresInvoice") === "true",
        taxId: String(formData.get("taxId") ?? ""),
        termsAccepted: formData.get("termsAccepted") === "true",
        website: String(formData.get("website") ?? "")
      }
    : json;
  const parsed = customerEnrollmentInput.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Revisa los datos de tu solicitud." },
      { status: 400 }
    );
  }

  const botPayload = payload as { formOpenedAt?: unknown; website?: unknown } | null;
  const openedAt =
    typeof botPayload?.formOpenedAt === "number" ? botPayload.formOpenedAt : Number.NaN;
  const honeypotFilled =
    typeof botPayload?.website === "string" && botPayload.website.trim();
  if (honeypotFilled || !Number.isFinite(openedAt) || Date.now() - openedAt < 1_200) {
    // Do not help automated clients distinguish a trap from a valid submission.
    return accepted();
  }

  const needsTaxCertificate = !parsed.data.isBusiness && parsed.data.requiresInvoice;
  if (
    needsTaxCertificate &&
    (!(document instanceof File) || !(await isValidCustomerDocument(document)))
  ) {
    return NextResponse.json(
      {
        error:
          "Adjunta tu Constancia de Situación Fiscal en PDF, JPG o PNG (máximo 8 MB)."
      },
      { status: 400 }
    );
  }
  if (!needsTaxCertificate && document !== null && document !== undefined) {
    return NextResponse.json(
      { error: "Este perfil no requiere adjuntar una constancia fiscal." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const rateError = await assertRequestRate(
    request,
    email,
    "customer-enrollment",
    4,
    15 * 60_000
  );
  if (rateError) {
    return rateError;
  }

  const enrollment = await createCustomerEnrollment(parsed.data);
  if (!enrollment) return accepted();

  if (document instanceof File) {
    if (!enrollment.accountId) {
      return NextResponse.json(
        { error: "No fue posible resguardar tu documento." },
        { status: 500 }
      );
    }
    const stored = await writeCustomerEnrollmentDocument({
      accountId: enrollment.accountId,
      file: document
    });
    try {
      await database.customerEnrollmentDocument.create({
        data: {
          accountId: enrollment.accountId,
          bytes: document.size,
          contentType: document.type,
          filename: stored.filename,
          storageKey: stored.storageKey
        }
      });
    } catch (error) {
      await removeCustomerEnrollmentDocument(stored.storageKey).catch(() => undefined);
      throw error;
    }
  }

  after(async () => {
    if (!(await verificationEmailDeliveryIsConfigured())) {
      await markCustomerVerificationDelivery(
        enrollment.verificationId,
        "FAILED",
        "delivery-not-configured"
      );
      return;
    }
    const delivery = await sendCustomerVerificationEmail(enrollment);
    await markCustomerVerificationDelivery(
      enrollment.verificationId,
      delivery.error ? "FAILED" : "QUEUED",
      delivery.error ?? undefined
    );
  });
  return accepted();
}
