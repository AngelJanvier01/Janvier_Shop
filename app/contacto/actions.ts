"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { recordDiagnosticRequest } from "@/lib/diagnostics/intake";
import {
  createDiagnosticWhatsAppUrl,
  diagnosticRequestInputSchema,
  fingerprintDiagnosticRequest
} from "@/lib/diagnostics/request";
import {
  type DiagnosticAction,
  verifyDiagnosticChallenge
} from "@/lib/diagnostics/turnstile";
import { isHeaderRateLimited, requestClientIdentity } from "@/lib/security/request-guard";
import { createWhatsAppUrl } from "@/components/layout/navigation";

export type DiagnosticRequestState = {
  error?: string;
  success?: string;
  whatsappUrl?: string;
  fallback?: boolean;
};

const unavailable = {
  error:
    "No pudimos registrar tu solicitud en este momento. Puedes escribirnos por WhatsApp.",
  fallback: true
};

export async function submitDiagnosticRequest(
  action: DiagnosticAction,
  _previousState: DiagnosticRequestState,
  formData: FormData
): Promise<DiagnosticRequestState> {
  void _previousState;
  if (action !== "contact" && action !== "diagnostic") return unavailable;
  const parsed = diagnosticRequestInputSchema.safeParse({
    budgetRange: formData.get("budgetRange") || undefined,
    companyName: formData.get("companyName") || undefined,
    contactName: formData.get("contactName"),
    email: formData.get("email"),
    message: formData.get("message"),
    phone: formData.get("phone") || undefined,
    service: formData.get("service"),
    timeline: formData.get("timeline") || undefined
  });
  if (!parsed.success) {
    return { error: "Revisa los campos requeridos antes de enviar tu solicitud." };
  }
  const honey = Boolean(formData.get("website"));
  const requestHeaders = await headers();
  if (
    await isHeaderRateLimited(
      requestHeaders,
      "public",
      honey ? "diagnostic-trap" : "diagnostic-ingress",
      60
    )
  )
    return unavailable;

  if (!honey) {
    const challenge = await verifyDiagnosticChallenge(
      action,
      formData.get("turnstileToken")
    );
    if (challenge === "unavailable") return unavailable;
    if (challenge === "rejected") {
      return {
        error: "Vuelve a completar la verificación antes de enviar tu solicitud.",
        fallback: true
      };
    }
  }

  const identity = requestClientIdentity(requestHeaders);
  const fingerprint = fingerprintDiagnosticRequest(
    identity.startsWith("proxy-") ? null : identity
  );
  try {
    const outcome = await recordDiagnosticRequest(
      parsed.data,
      action,
      fingerprint,
      honey
    );
    if (outcome === "limited") {
      return {
        error:
          "Ya recibimos varias solicitudes recientes. Escríbenos por WhatsApp si necesitas continuar ahora.",
        fallback: true
      };
    }
  } catch {
    console.error("JANVIER could not persist a diagnostic request");
    return unavailable;
  }

  revalidatePath("/admin");
  revalidatePath("/admin/diagnosticos");
  return {
    success:
      "Solicitud registrada. Puedes continuar por WhatsApp para acelerar la conversación.",
    whatsappUrl: honey
      ? createWhatsAppUrl("Hola, quisiera continuar con una solicitud de diagnóstico.")
      : createDiagnosticWhatsAppUrl(parsed.data)
  };
}
