import { afterAll, describe, expect, it, vi } from "vitest";
import { database } from "@/lib/database";
import { persistHostEvidence, recordWebRecovery } from "@/lib/monitoring/forensic-store";
import type { HostEvidence } from "@/lib/monitoring/host-spool";
import {
  completeForensicDiagnoses,
  queueForensicDeliveries
} from "@/lib/monitoring/forensic-notifications";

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
      await database.forensicEvent.deleteMany({ where: { id: { in: ids } } });
      if (incidentId)
        await database.forensicIncident.delete({ where: { id: incidentId } });
    }
  });
});
