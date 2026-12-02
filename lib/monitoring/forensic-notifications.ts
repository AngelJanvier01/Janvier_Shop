import { EmailNotificationKind } from "@/app/generated/prisma/client";
import { database } from "@/lib/database";
import { getEmailConfiguration } from "@/lib/notifications/config";
import { queueAdminEmail } from "@/lib/notifications/outbox";
import { correlateOomEvidence } from "./oom-correlation";

const titles: Record<string, string> = {
  INITIAL: "Servicio con incidencia",
  OOM: "Memoria agotada en el contenedor",
  MEMORY_CRITICAL: "Presión crítica de memoria",
  RECOVERY: "Servicio recuperado",
  REPORT: "Diagnóstico de incidente"
};

/** Queue through the existing outbox, never through a second mail transport. */
export async function queueForensicDeliveries(limit = 20) {
  const pending = await database.forensicDelivery.findMany({
    where: { state: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true }
  });
  for (const { id } of pending) {
    await database.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"forensic-delivery:" + id}))::text`;
      const delivery = await tx.forensicDelivery.findUnique({
        where: { id },
        include: { incident: true }
      });
      if (!delivery || delivery.state !== "PENDING") return;
      const item = delivery.incident;
      const evidence = await tx.forensicEvent.findMany({
        where: { incidentId: item.id },
        select: { kind: true, payload: true },
        orderBy: { observedAt: "desc" },
        take: 200
      });
      const oomEvidence = await tx.forensicEvent.findMany({
        where: { incidentId: item.id, kind: { in: ["OOM", "OOM_HINT"] } },
        select: { id: true, kind: true, source: true, service: true, containerId: true,
          observedAt: true, payload: true },
        take: 2001
      });
      const oomGroups = oomEvidence.length <= 2000 ? correlateOomEvidence(oomEvidence) : null;
      const confirmedOoms = oomGroups?.filter((group) => group.confirmed && !group.ambiguous).length;
      const unresolvedOoms = oomGroups?.filter((group) => group.ambiguous).length;
      const memory = evidence.find((event) => event.kind === "MEMORY")?.payload;
      const measured =
        memory && typeof memory === "object" && !Array.isArray(memory)
          ? (memory as Record<string, unknown>)
          : null;
      const bytes = (value: unknown) =>
        typeof value === "number"
          ? `${(value / 1048576).toFixed(0)} MiB`
          : "No disponible";
      const label = titles[delivery.kind];
      if (!label) return;
      const result = await queueAdminEmail(
        {
          kind: EmailNotificationKind.ADMIN_OPERATIONS_ALERT,
          dedupeKey: delivery.dedupeKey,
          subject: `JANVIER · ${label} · ${item.service}`,
          title: label,
          summary: "Resumen operativo de la evidencia disponible.",
          tone: delivery.kind === "RECOVERY" ? "signal" : "alert",
          priority: 80,
          actionLabel: "Abrir panel privado",
          actionUrl: getEmailConfiguration().appUrl + "/admin/operaciones",
          details: [
            { label: "Servicio", value: item.service },
            { label: "Inicio UTC", value: item.openedAt.toISOString() },
            {
              label: "Recuperación UTC",
              value: item.recoveredAt?.toISOString() ?? "No disponible"
            },
            { label: "Diagnóstico", value: item.diagnosis },
            { label: "Certeza", value: item.certainty },
            { label: "OOM correlacionados", value: oomGroups
              ? `${confirmedOoms} inequívocos; ${unresolvedOoms} grupos ambiguos`
              : "No disponible: evidencia excede el límite de correlación" },
            { label: "Memoria observada", value: bytes(measured?.memoryCurrent) },
            { label: "Límite de memoria", value: bytes(measured?.memoryLimit) },
            {
              label: "Arranques observados",
              value: String(
                evidence.filter((event) => event.kind === "CONTAINER_START").length
              )
            },
            { label: "Cobertura", value: "Parcial; consultar expediente" }
          ]
        },
        tx
      );
      const existing =
        result.queued ||
        (await tx.emailOutbox.count({
          where: { dedupeKey: { startsWith: delivery.dedupeKey + ":" } }
        }));
      if (existing)
        await tx.forensicDelivery.update({ where: { id }, data: { state: "ENQUEUED" } });
    });
  }
  const queued = await database.forensicDelivery.findMany({
    where: { state: "ENQUEUED" },
    select: { id: true, dedupeKey: true },
    take: limit
  });
  for (const delivery of queued) {
    const rows = await database.emailOutbox.findMany({
      where: { dedupeKey: { startsWith: delivery.dedupeKey + ":" } },
      select: { status: true }
    });
    if (!rows.length) continue;
    const state = rows.every((row) => row.status === "SENT")
      ? "SENT"
      : rows.some((row) => row.status === "DEAD")
        ? "FAILED"
        : null;
    if (state)
      await database.forensicDelivery.updateMany({
        where: { id: delivery.id, state: "ENQUEUED" },
        data: { state }
      });
  }
}

/** Diagnosis is intentionally delayed until the post-recovery window has elapsed. */
export async function completeForensicDiagnoses(now: Date) {
  const incidents = await database.forensicIncident.findMany({
    where: {
      diagnosedAt: null,
      diagnosisDueAt: { lte: now },
      recoveredAt: { not: null }
    },
    select: { id: true },
    take: 20
  });
  for (const { id } of incidents) {
    await database.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"forensic-diagnosis:" + id}))::text`;
      const incident = await tx.forensicIncident.findUnique({ where: { id } });
      if (
        !incident ||
        incident.diagnosedAt ||
        !incident.diagnosisDueAt ||
        incident.diagnosisDueAt > now
      )
        return;
      const known = await tx.forensicEvent.findMany({
        where: { incidentId: id, containerId: { not: null } },
        distinct: ["containerId"],
        select: { containerId: true },
        take: 50
      });
      const containers = known.flatMap((event) => event.containerId ? [event.containerId] : []);
      if (containers.length && incident.recoveredAt) {
        const nextIncident = await tx.forensicIncident.findFirst({
          where: { service: incident.service, openedAt: { gt: incident.recoveredAt } },
          orderBy: { openedAt: "asc" }, select: { openedAt: true }
        });
        const postEnd = new Date(incident.recoveredAt.getTime() + 3 * 60_000);
        const end = nextIncident && nextIncident.openedAt < postEnd ? nextIncident.openedAt : postEnd;
        await tx.forensicEvent.updateMany({
          where: {
            incidentId: null,
            service: incident.service,
            containerId: { in: containers },
            observedAt: { gte: new Date(incident.openedAt.getTime() - 5 * 60_000), lt: end }
          },
          data: { incidentId: id }
        });
      }
      await tx.forensicIncident.update({ where: { id }, data: { diagnosedAt: now } });
      await tx.forensicDelivery.upsert({
        where: { incidentId_kind: { incidentId: id, kind: "REPORT" } },
        update: {},
        create: { incidentId: id, kind: "REPORT", dedupeKey: `forensic:${id}:REPORT` }
      });
    });
  }
}
