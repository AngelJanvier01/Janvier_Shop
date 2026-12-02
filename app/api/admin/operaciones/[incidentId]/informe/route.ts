import { NextResponse } from "next/server";
import { isPrivilegedAdminRole } from "@/lib/auth/admin-access";
import { getCurrentAdmin } from "@/lib/auth/current-admin";
import { database } from "@/lib/database";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ incidentId: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!isPrivilegedAdminRole(admin.role))
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const { incidentId } = await context.params;
  const incident = await database.forensicIncident.findUnique({
    where: { id: incidentId },
    include: { events: { orderBy: { observedAt: "asc" }, take: 500 }, deliveries: true }
  });
  if (!incident) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  try {
    await database.adminAuditEvent.create({
      data: {
        type: "FORENSIC_REPORT_DOWNLOADED",
        userId: admin.id,
        metadata: { incidentId }
      }
    });
  } catch {
    return NextResponse.json({ error: "Auditoría no disponible" }, { status: 503 });
  }
  return new NextResponse(JSON.stringify(incident, null, 2), {
    headers: {
      "cache-control": "private, no-store",
      "content-type": "application/json; charset=utf-8",
      "content-disposition": "attachment; filename=janvier-incidente.json",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox"
    }
  });
}
