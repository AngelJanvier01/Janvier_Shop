import { afterAll, describe, expect, it, vi } from "vitest";
import { database } from "@/lib/database";
import {
  persistHostEvidence,
  recordWebFailure,
  recordWebRecovery
} from "@/lib/monitoring/forensic-store";
import type { HostEvidence } from "@/lib/monitoring/host-spool";
import {
  completeForensicDiagnoses,
  queueForensicDeliveries
} from "@/lib/monitoring/forensic-notifications";
import { pruneForensicSamples } from "@/lib/monitoring/forensic-retention";

const isolated =
  process.env.JANVIER_FORENSIC_DB_TEST === "1" &&
  /^postgresql:\/\/janvier_test:janvier_test_only@127\.0\.0\.1:55484\/janvier_test\?schema=public$/.test(
    process.env.DATABASE_URL ?? ""
  );

describe.skipIf(!isolated)("forensic incidents in disposable PostgreSQL", () => {
  afterAll(async () => database.$disconnect());

  it("persists two OOMs, one incident, partial and complete recovery, and unique delivery intents", async () => {
    const ids = ["1".repeat(64), "2".repeat(64), "3".repeat(64)];
    const initial: HostEvidence = {
      kind: "OOM",
      source: "CGROUP",
      service: "web",
      containerId: "a".repeat(64),
      observedAt: "2026-12-01T22:09:02Z",
      oomKillCount: 1
    };
    let incidentId: string | undefined;
    try {
      await Promise.all([
        persistHostEvidence(ids[0], initial),
        persistHostEvidence(ids[0], initial)
      ]);
      await persistHostEvidence(ids[1], {
        kind: "CONTAINER_DIE",
        source: "DOCKER",
        service: "web",
        containerId: initial.containerId,
        observedAt: "2026-12-01T22:09:03Z",
        exitCode: 137
      });
      await persistHostEvidence(ids[2], {
        ...initial,
        observedAt: "2026-12-01T22:09:55Z",
        oomKillCount: 2
      });
      const saved = await database.forensicEvent.findMany({
        where: { id: { in: ids } },
        orderBy: { observedAt: "asc" }
      });
      expect(saved).toHaveLength(3);
      incidentId = saved[0].incidentId ?? undefined;
      expect(incidentId).toBeDefined();
      expect(new Set(saved.map((row) => row.incidentId))).toEqual(new Set([incidentId]));
      await recordWebRecovery(true, false, new Date("2026-12-01T22:10:03Z"));
      expect(
        (
          await database.forensicIncident.findUniqueOrThrow({
            where: { id: incidentId! }
          })
        ).recoveredAt
      ).toBeNull();
      await recordWebRecovery(true, true, new Date("2026-12-01T22:10:03Z"));
      await recordWebRecovery(true, true, new Date("2026-12-01T22:10:03Z"));
      const incident = await database.forensicIncident.findUniqueOrThrow({
        where: { id: incidentId! },
        include: { deliveries: true }
      });
      expect(incident.diagnosis).toBe("OOM_CONFIRMED");
      expect(incident.certainty).toBe("CONFIRMED");
      expect(incident.diagnosisDueAt?.toISOString()).toBe("2026-12-01T22:13:03.000Z");
      expect(incident.deliveries.map((item) => item.kind).sort()).toEqual([
        "INITIAL",
        "OOM",
        "RECOVERY"
      ]);
      expect(incident.deliveries.every((item) => item.state === "PENDING")).toBe(true);
      await completeForensicDiagnoses(new Date("2026-12-01T22:13:02Z"));
      expect(
        (
          await database.forensicIncident.findUniqueOrThrow({
            where: { id: incidentId! }
          })
        ).diagnosedAt
      ).toBeNull();
      await completeForensicDiagnoses(new Date("2026-12-01T22:13:04Z"));
      await completeForensicDiagnoses(new Date("2026-12-01T22:13:05Z"));
      vi.stubEnv("MAIL_ENABLED", "false");
      await queueForensicDeliveries();
      expect(
        (await database.forensicDelivery.findMany({ where: { incidentId } })).every(
          (item) => item.state === "PENDING"
        )
      ).toBe(true);
      vi.stubEnv("MAIL_ENABLED", "true");
      vi.stubEnv("ALERT_RECIPIENTS", "forensic-fixture@example.test");
      vi.stubEnv("APP_URL", "https://janvier.example");
      await queueForensicDeliveries();
      await queueForensicDeliveries();
      const deliveries = await database.forensicDelivery.findMany({
        where: { incidentId }
      });
      expect(deliveries).toHaveLength(4);
      expect(deliveries.every((item) => item.state === "ENQUEUED")).toBe(true);
      const queued = await database.emailOutbox.findMany({
        where: { dedupeKey: { startsWith: `forensic:${incidentId}:` } }
      });
      expect(queued).toHaveLength(4);
      expect(queued.every((item) => item.status === "PENDING")).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      if (incidentId)
        await database.emailOutbox.deleteMany({
          where: { dedupeKey: { startsWith: `forensic:${incidentId}:` } }
        });
      await database.forensicEvent.deleteMany({
        where: { OR: [{ id: { in: ids } }, ...(incidentId ? [{ incidentId }] : [])] }
      });
      if (incidentId)
        await database.forensicIncident.delete({ where: { id: incidentId } });
    }
  });

  it("persists memory pressure across samples and does not recover while critical", async () => {
    const ids = ["4", "5", "6", "7", "8", "9"].map((x) => x.repeat(64));
    const sample = (at: number, used: number): HostEvidence => ({
      kind: "MEMORY",
      source: "CGROUP",
      service: "web",
      containerId: "b".repeat(64),
      observedAt: new Date(
        Date.parse("2026-12-01T22:00:00Z") + at * 15_000
      ).toISOString(),
      memoryCurrent: used,
      memoryLimit: 100
    });
    let incidentId: string | undefined;
    try {
      for (let i = 0; i < 3; i++) await persistHostEvidence(ids[i], sample(i, 90));
      const incident = await database.forensicIncident.findFirstOrThrow({
        where: { service: "web", recoveredAt: null },
        include: { deliveries: true }
      });
      incidentId = incident.id;
      expect(incident.deliveries.map((item) => item.kind).sort()).toEqual([
        "INITIAL",
        "MEMORY_CRITICAL"
      ]);
      await recordWebRecovery(true, true, new Date("2026-12-01T22:01:00Z"));
      expect(
        (await database.forensicIncident.findUniqueOrThrow({ where: { id: incidentId } }))
          .recoveredAt
      ).toBeNull();
      for (let i = 3; i < 6; i++) await persistHostEvidence(ids[i], sample(i, 60));
      await recordWebRecovery(true, true, new Date("2026-12-01T22:02:00Z"));
      expect(
        (await database.forensicIncident.findUniqueOrThrow({ where: { id: incidentId } }))
          .recoveredAt
      ).not.toBeNull();
    } finally {
      await database.forensicEvent.deleteMany({
        where: { OR: [{ id: { in: ids } }, ...(incidentId ? [{ incidentId }] : [])] }
      });
      if (incidentId)
        await database.forensicIncident.delete({ where: { id: incidentId } });
      await database.forensicPressure.deleteMany({ where: { service: "web" } });
    }
  });

  it("retains OOM evidence while pruning old routine samples", async () => {
    const memory = "a".repeat(64);
    const oom = "b".repeat(64);
    try {
      await database.forensicEvent.createMany({
        data: [
          {
            id: memory,
            service: "host",
            kind: "MEMORY",
            source: "CGROUP",
            observedAt: new Date("2026-01-01T00:00:00Z"),
            payload: {}
          },
          {
            id: oom,
            service: "host",
            kind: "OOM",
            source: "KERNEL",
            observedAt: new Date("2026-01-01T00:00:00Z"),
            payload: {}
          }
        ]
      });
      await pruneForensicSamples(new Date("2026-12-02T00:00:00Z"), 30);
      expect(
        await database.forensicEvent.findUnique({ where: { id: memory } })
      ).toBeNull();
      expect(
        await database.forensicEvent.findUnique({ where: { id: oom } })
      ).not.toBeNull();
    } finally {
      await database.forensicEvent.deleteMany({ where: { id: { in: [memory, oom] } } });
    }
  });

  it("stores HTTP failures without treating 502 as OOM", async () => {
    let incidentId: string | undefined;
    try {
      await recordWebFailure(true, false, new Date("2026-12-01T22:09:00Z"), 200, 502);
      const incident = await database.forensicIncident.findFirstOrThrow({
        where: { service: "web", recoveredAt: null },
        include: { events: true }
      });
      incidentId = incident.id;
      expect(incident.diagnosis).toBe("TUNNEL_OR_EDGE_FAILURE");
      expect(incident.certainty).toBe("PROBABLE");
      expect(incident.events[0].payload).toMatchObject({ publicStatus: 502 });
      await recordWebFailure(false, false, new Date("2026-12-01T22:09:30Z"), 503, 502);
      expect(
        (await database.forensicIncident.findUniqueOrThrow({ where: { id: incidentId } }))
          .diagnosis
      ).toBe("UNKNOWN_CAUSE");
    } finally {
      if (incidentId) {
        await database.forensicEvent.deleteMany({ where: { incidentId } });
        await database.forensicIncident.delete({ where: { id: incidentId } });
      }
    }
  });
});
