"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSettingsAdmin } from "@/lib/auth/current-admin";
import { database } from "@/lib/database";

const input = z.object({
  id: z.string().cuid(),
  note: z.string().trim().max(1000)
});

export async function reviewIncident(form: FormData) {
  const { admin } = await requireSettingsAdmin();
  const parsed = input.safeParse({ id: form.get("id"), note: form.get("note") });
  if (!parsed.success) throw new Error("Datos de revisión inválidos");
  // Avoid obvious credentials; this is not a guarantee against sensitive text.
  if (
    /authorization|password|contraseñ|cookie|bearer|token|postgres(?:ql)?:|\b\d{13,19}\b/i.test(
      parsed.data.note
    )
  ) {
    throw new Error("La nota contiene información que no debe almacenarse");
  }
  await database.$transaction(async (tx) => {
    await tx.forensicIncident.update({
      where: { id: parsed.data.id },
      data: {
        reviewedAt: new Date(),
        reviewedBy: admin.id,
        reviewNote: parsed.data.note || null
      }
    });
    await tx.adminAuditEvent.create({
      data: {
        type: "FORENSIC_INCIDENT_REVIEWED",
        userId: admin.id,
        metadata: { incidentId: parsed.data.id }
      }
    });
  });
  revalidatePath("/admin/operaciones");
}
