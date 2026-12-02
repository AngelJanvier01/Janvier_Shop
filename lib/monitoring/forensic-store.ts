import type { Prisma } from "@/app/generated/prisma/client";
import { createHash } from "node:crypto";
import { database } from "@/lib/database";
import { classifyIncident } from "./incident-evidence";
import type { HostEvidence } from "./host-spool";
import type { HttpObservation } from "./http-spool";
import { evaluateMemoryPressure, type PressureLevel } from "./memory-pressure";

/** Import each new legacy transition once without changing the historical outbox. */
export async function reconcileLegacyWebIncident() {
  await database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"janvier-forensics:web"}))::text`;
    const keys = ["web-internal", "web-public"];
    const latest = await Promise.all(keys.map((key) => tx.emailOutbox.findFirst({
      where: { dedupeKey: { startsWith: `operations-monitor:${key}:` } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, createdAt: true, dedupeKey: true }
    })));
    const pending = [];
    for (let i = 0; i < latest.length; i++) {
      const row = latest[i];
      if (!row) continue;
      const marker = createHash("sha256").update(`legacy-web-transition:v1:${keys[i]}:${row.id}`).digest("hex");
      if (!(await tx.forensicEvent.findUnique({ where: { id: marker }, select: { id: true } })))
        pending.push({ key: keys[i], marker, row });
    }
    const active = pending.filter(({ row }) => row.dedupeKey.includes(":alert:"));
    let incident = await tx.forensicIncident.findFirst({ where: { service: "web", recoveredAt: null } });
    if (active.length && !incident) {
      incident = await tx.forensicIncident.create({ data: { service: "web",
        openedAt: new Date(Math.min(...active.map(({ row }) => row.createdAt.getTime()))) } });
      // The old outbox already owns the initial notification, including retries.
    }
    for (const { key, marker, row } of pending) {
      await tx.forensicEvent.create({ data: { id: marker, incidentId: incident?.id, service: "web",
        kind: "LEGACY_TRANSITION", source: "MONITOR", observedAt: new Date(),
        payload: { key, legacyId: row.id, active: row.dedupeKey.includes(":alert:") } } });
    }
  });
}

/** Transactionally apply a durable observation and its incident transition exactly once. */
export async function persistHttpObservation(id: string, event: HttpObservation, allowRecovery: boolean) {
  await database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"janvier-forensics:web"}))::text`;
    if (await tx.forensicEvent.findUnique({ where: { id }, select: { id: true } })) return;
    const now = new Date(event.observedAt);
    const failed = event.localHealthy === false || event.publicHealthy === false;
    const healthy = event.localHealthy === true && event.publicHealthy === true;
    if (healthy && !allowRecovery) throw new Error("Host evidence must be reconciled before recovery");
    let incident = await tx.forensicIncident.findFirst({
      where: { service: "web", recoveredAt: null }, orderBy: { openedAt: "desc" }
    });
    if (!incident) {
      incident = await tx.forensicIncident.findFirst({
        where: { service: "web", openedAt: { lte: now }, recoveredAt: { gte: now } },
        orderBy: { openedAt: "desc" }
      });
    }
    if (failed && !incident) {
      incident = await tx.forensicIncident.create({ data: { service: "web", openedAt: now } });
      await tx.forensicDelivery.create({ data: {
        incidentId: incident.id, kind: "INITIAL", dedupeKey: `forensic:${incident.id}:INITIAL`
      } });
    }
    if (failed && incident && incident.certainty !== "CONFIRMED") {
      const inferred = classifyIncident({ service: "web", containerId: null,
        start: event.observedAt, end: event.observedAt, exitCode: null,
        localHealthy: event.localHealthy, publicHealthy: event.publicHealthy }, []);
      await tx.forensicIncident.update({ where: { id: incident.id },
        data: { diagnosis: inferred.type, certainty: inferred.confidence } });
    }
    if (failed && incident && !incident.recoveredAt && now < incident.openedAt) {
      incident = await tx.forensicIncident.update({ where: { id: incident.id }, data: { openedAt: now } });
    }
    let recovered = false;
    if (healthy && incident && !incident.recoveredAt && now >= incident.openedAt) {
      const pressure = await tx.forensicPressure.findUnique({ where: { service: "web" } });
      if (pressure?.level !== "CRITICAL") {
        await tx.forensicIncident.update({ where: { id: incident.id }, data: {
          recoveredAt: now, diagnosisDueAt: new Date(now.getTime() + 3 * 60_000)
        } });
        await tx.forensicDelivery.create({ data: { incidentId: incident.id, kind: "RECOVERY",
          dedupeKey: `forensic:${incident.id}:RECOVERY` } });
        recovered = true;
      }
    }
    await tx.forensicEvent.create({ data: { id, incidentId: incident?.id, service: "web",
      kind: failed ? "WEB_UNAVAILABLE" : recovered ? "WEB_RECOVERED" : "WEB_PROBE",
      source: "MONITOR", observedAt: now, payload: event as Prisma.InputJsonValue } });
  });
}

export async function persistHttpCoverageGap(id: string, start: string, end: string) {
  await database.forensicEvent.createMany({ data: [{ id, service: "web", kind: "COVERAGE_GAP",
    source: "MONITOR", observedAt: new Date(end), payload: { coverageStart: start, coverageEnd: end } }],
    skipDuplicates: true });
}

/**
 * Persist one authenticated event and its incident transition together.
 * Replay after a failed acknowledgement is safe because event IDs are unique.
 */
export async function persistHostEvidence(id: string, event: HostEvidence) {
  return database.$transaction(async (tx) => {
    // Serialize decisions for a service across monitor restarts or duplicate workers.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"janvier-forensics:" + event.service}))::text`;
    if (await tx.forensicEvent.findUnique({ where: { id }, select: { id: true } }))
      return;
    const observedAt = new Date(event.observedAt);
    let incident = await tx.forensicIncident.findFirst({
      where: { service: event.service, recoveredAt: null },
      orderBy: { openedAt: "desc" }
    });
    let criticalPressure = false;
    if (event.kind === "MEMORY") {
      const previous = await tx.forensicPressure.findUnique({
        where: { service: event.service }
      });
      if (!previous?.observedAt || observedAt > previous.observedAt) {
        const continuous =
          previous?.containerId === (event.containerId ?? null) &&
          !!previous?.observedAt &&
          observedAt.getTime() - previous.observedAt.getTime() <= 60_000;
        const next = evaluateMemoryPressure(
          {
            level: (previous?.level ?? "NORMAL") as PressureLevel,
            candidate: (continuous
              ? (previous?.candidate ?? null)
              : null) as PressureLevel | null,
            count: continuous ? (previous?.count ?? 0) : 0
          },
          event.memoryCurrent ?? null,
          event.memoryLimit ?? null
        );
        await tx.forensicPressure.upsert({
          where: { service: event.service },
          create: {
            service: event.service,
            ...next,
            containerId: event.containerId,
            observedAt
          },
          update: { ...next, containerId: event.containerId ?? null, observedAt }
        });
        criticalPressure = next.level === "CRITICAL" && previous?.level !== "CRITICAL";
      }
    }
    if (!incident) {
      // A replayed event may arrive after recovery; only attach if it actually
      // occurred inside the observed outage, never merely because it is nearby.
      incident = await tx.forensicIncident.findFirst({
        where: {
          service: event.service,
          openedAt: { lte: observedAt },
          recoveredAt: { gte: observedAt }
        },
        orderBy: { openedAt: "desc" }
      });
    }
    if (
      !incident &&
      (event.kind === "OOM" || event.kind === "CONTAINER_DIE" || criticalPressure)
    ) {
      incident = await tx.forensicIncident.create({
        data: { service: event.service, openedAt: observedAt, severity: "CRITICAL" }
      });
      await tx.forensicDelivery.create({
        data: {
          incidentId: incident.id,
          kind: "INITIAL",
          dedupeKey: `forensic:${incident.id}:INITIAL`
        }
      });
    }
    if (incident && criticalPressure) {
      await tx.forensicIncident.update({
        where: { id: incident.id },
        data: { severity: "CRITICAL" }
      });
      await tx.forensicDelivery.upsert({
        where: { incidentId_kind: { incidentId: incident.id, kind: "MEMORY_CRITICAL" } },
        update: {},
        create: {
          incidentId: incident.id,
          kind: "MEMORY_CRITICAL",
          dedupeKey: `forensic:${incident.id}:MEMORY_CRITICAL`
        }
      });
    }
    if (
      incident &&
      event.kind === "OOM" &&
      (event.source === "CGROUP" || event.source === "KERNEL") &&
      event.containerId
    ) {
      const diagnosis = classifyIncident(
        {
          service: event.service,
          containerId: event.containerId,
          start: event.observedAt,
          end: event.observedAt,
          exitCode: null,
          localHealthy: null,
          publicHealthy: null
        },
        [
          {
            kind: "OOM",
            source: event.source,
            service: event.service,
            containerId: event.containerId,
            observedAt: event.observedAt
          }
        ]
      );
      if (diagnosis.confidence === "CONFIRMED") {
        await tx.forensicIncident.update({
          where: { id: incident.id },
          data: {
            diagnosis: diagnosis.type,
            certainty: diagnosis.confidence,
            severity: "CRITICAL"
          }
        });
        await tx.forensicDelivery.upsert({
          where: { incidentId_kind: { incidentId: incident.id, kind: "OOM" } },
          update: {},
          create: {
            incidentId: incident.id,
            kind: "OOM",
            dedupeKey: `forensic:${incident.id}:OOM`
          }
        });
      }
    }
    await tx.forensicEvent.create({
      data: {
        id,
        incidentId: incident?.id,
        service: event.service,
        kind: event.kind,
        source: event.source,
        containerId: event.containerId,
        observedAt,
        payload: event as Prisma.InputJsonValue
      }
    });
  });
}

/** A recovery is recorded only after both probes have actually succeeded. */
export async function recordWebRecovery(
  localHealthy: boolean | null,
  publicHealthy: boolean | null,
  now: Date
) {
  if (localHealthy !== true || publicHealthy !== true) return;
  await database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"janvier-forensics:web"}))::text`;
    const incident = await tx.forensicIncident.findFirst({
      where: { service: "web", recoveredAt: null },
      orderBy: { openedAt: "desc" }
    });
    if (!incident || now < incident.openedAt) return;
    const pressure = await tx.forensicPressure.findUnique({ where: { service: "web" } });
    if (pressure?.level === "CRITICAL") return;
    await tx.forensicIncident.update({
      where: { id: incident.id },
      data: { recoveredAt: now, diagnosisDueAt: new Date(now.getTime() + 3 * 60_000) }
    });
    const eventId = createHash("sha256")
      .update(`web-recovered:${incident.id}:${now.toISOString()}`)
      .digest("hex");
    await tx.forensicEvent.createMany({
      data: [
        {
          id: eventId,
          incidentId: incident.id,
          service: "web",
          kind: "WEB_RECOVERED",
          source: "MONITOR",
          observedAt: now,
          payload: { localHealthy, publicHealthy }
        }
      ],
      skipDuplicates: true
    });
    await tx.forensicDelivery.create({
      data: {
        incidentId: incident.id,
        kind: "RECOVERY",
        dedupeKey: `forensic:${incident.id}:RECOVERY`
      }
    });
  });
}

/** Persist a single incident identity for failed public or internal checks. */
export async function recordWebFailure(
  localHealthy: boolean | null,
  publicHealthy: boolean | null,
  now: Date,
  localStatus: number | null = null,
  publicStatus: number | null = null
) {
  if (localHealthy !== false && publicHealthy !== false) return;
  await database.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"janvier-forensics:web"}))::text`;
    const active = await tx.forensicIncident.findFirst({
      where: { service: "web", recoveredAt: null },
      select: { id: true, certainty: true }
    });
    const incident =
      active ??
      (await tx.forensicIncident.create({
        data: { service: "web", openedAt: now },
        select: { id: true, certainty: true }
      }));
    if (!active) {
      await tx.forensicDelivery.create({
        data: {
          incidentId: incident.id,
          kind: "INITIAL",
          dedupeKey: `forensic:${incident.id}:INITIAL`
        }
      });
    }
    if (incident.certainty !== "CONFIRMED") {
      const inferred = classifyIncident(
        {
          service: "web",
          containerId: null,
          start: now.toISOString(),
          end: now.toISOString(),
          exitCode: null,
          localHealthy,
          publicHealthy
        },
        []
      );
      await tx.forensicIncident.update({
        where: { id: incident.id },
        data: { diagnosis: inferred.type, certainty: inferred.confidence }
      });
    }
    const payload = { localHealthy, publicHealthy, localStatus, publicStatus };
    const eventId = createHash("sha256")
      .update(`web-probe:${incident.id}:${now.toISOString()}:${JSON.stringify(payload)}`)
      .digest("hex");
    await tx.forensicEvent.createMany({
      data: [
        {
          id: eventId,
          incidentId: incident.id,
          service: "web",
          kind: "WEB_UNAVAILABLE",
          source: "MONITOR",
          observedAt: now,
          payload
        }
      ],
      skipDuplicates: true
    });
  });
}
