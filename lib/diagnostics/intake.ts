import type { Prisma } from "@/app/generated/prisma/client";
import { database } from "@/lib/database";
import { fingerprintDiagnosticRequest, type DiagnosticRequestInput } from "./request";
import type { DiagnosticAction } from "./turnstile";
import { queueAdminEmail } from "@/lib/notifications/outbox";

const hour = 60 * 60 * 1000;

export async function lockDiagnosticIdentity(
  transaction: Prisma.TransactionClient,
  email: string,
  bucket: "inbox" | "spam",
  fingerprint?: string | null
) {
  const prefix = "diagnostics:" + bucket + ":";
  const keys = [
    prefix + "email:" + email,
    ...(fingerprint ? [prefix + "address:" + fingerprint] : [])
  ].sort();
  for (const key of keys) {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 113))`;
  }
}

export async function queueDiagnosticAlert(
  transaction: Prisma.TransactionClient,
  request: {
    id: string;
    contactName: string;
    companyName?: string | null;
    service: string;
  }
) {
  await queueAdminEmail(
    {
      details: [
        { label: "Contacto", value: request.contactName },
        { label: "Servicio", value: request.service },
        ...(request.companyName ? [{ label: "Empresa", value: request.companyName }] : [])
      ],
      dedupeKey: "diagnostic-request:" + request.id,
      kind: "DIAGNOSTIC_REQUEST_RECEIVED",
      priority: 25,
      subject: "JANVIER · Nueva solicitud de contacto",
      summary: "Se registró una solicitud en el tablero privado de diagnósticos.",
      title: "Nueva solicitud recibida",
      tone: "signal"
    },
    transaction
  );
}

export async function recordDiagnosticRequest(
  input: DiagnosticRequestInput,
  action: DiagnosticAction,
  fingerprint: string | null,
  honeypot: boolean
): Promise<"accepted" | "limited"> {
  const normalized = [
    input.email,
    input.service,
    input.message,
    input.companyName,
    input.contactName,
    input.phone,
    input.budgetRange,
    input.timeline
  ].map((value) => value?.normalize("NFC").replace(/\s+/g, " ").trim() ?? "");
  const intakeDigest = fingerprintDiagnosticRequest(JSON.stringify(normalized));
  const emailSince = new Date(Date.now() - 24 * hour);
  const addressSince = new Date(Date.now() - hour);
  const status = honeypot ? "SPAM" : "NEW";
  const bucket = honeypot ? "spam" : "inbox";
  return database.$transaction(async (transaction) => {
    await lockDiagnosticIdentity(transaction, input.email, bucket, fingerprint);
    const statusFilter: Prisma.DiagnosticRequestWhereInput = honeypot
      ? { status: "SPAM" }
      : { status: { not: "SPAM" } };
    const duplicate = await transaction.diagnosticRequest.findFirst({
      select: { id: true },
      where: { ...statusFilter, intakeDigest, createdAt: { gte: emailSince } }
    });
    if (duplicate) return "accepted";

    const fromEmail = await transaction.diagnosticRequest.count({
      where: { ...statusFilter, email: input.email, createdAt: { gte: emailSince } }
    });
    if (fromEmail >= 3) return "limited";
    if (fingerprint) {
      const fromAddress = await transaction.diagnosticRequest.count({
        where: {
          ...statusFilter,
          requestFingerprint: fingerprint,
          createdAt: { gte: addressSince }
        }
      });
      if (fromAddress >= 3) return "limited";
    }

    const { website: _website, ...request } = input;
    void _website;
    const created = await transaction.diagnosticRequest.create({
      data: {
        ...request,
        intakeDigest,
        requestFingerprint: fingerprint,
        source: action === "diagnostic" ? "DIAGNOSTIC_FORM" : "CONTACT_FORM",
        spamReason: honeypot ? "HONEYPOT" : null,
        status
      }
    });
    if (!honeypot) await queueDiagnosticAlert(transaction, created);
    return "accepted";
  });
}
