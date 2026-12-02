import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { database } from "@/lib/database";
import { consumeHostSpool } from "@/lib/monitoring/host-spool";
import { persistHostEvidence, recordWebRecovery } from "@/lib/monitoring/forensic-store";
import {
  completeForensicDiagnoses,
  queueForensicDeliveries
} from "@/lib/monitoring/forensic-notifications";

const isolated =
  process.env.JANVIER_FORENSIC_DB_TEST === "1" &&
  /^postgresql:\/\/janvier_test:janvier_test_only@127\.0\.0\.1:55484\/janvier_test\?schema=public$/.test(
    process.env.DATABASE_URL ?? ""
  );

describe.skipIf(!isolated)("collector to outbox circuit", () => {
  afterAll(async () => database.$disconnect());
  it("ingests collector files, deduplicates two OOMs and queues one diagnostic", async () => {
    const parent = await mkdtemp(join(tmpdir(), "janvier-circuit-"));
    const spool = join(parent, "spool");
    const code = `
import sys
sys.path.insert(0, "scripts/monitoring")
from host_spool import Spool
s=Spool(sys.argv[1], b"test-key-" * 4)
base={"service":"web","containerId":"a"*64}
for k,source,t,extra in [
 ("OOM","CGROUP","2026-12-01T22:09:02Z",{"oomKillCount":1}),
 ("CONTAINER_DIE","DOCKER","2026-12-01T22:09:03Z",{"exitCode":137}),
 ("CONTAINER_START","DOCKER","2026-12-01T22:09:04Z",{}),
 ("OOM","CGROUP","2026-12-01T22:09:55Z",{"oomKillCount":2}),
 ("CONTAINER_DIE","DOCKER","2026-12-01T22:09:56Z",{"exitCode":137}),
 ("CONTAINER_START","DOCKER","2026-12-01T22:09:57Z",{})
]:
 s.put({**base,"kind":k,"source":source,"observedAt":t,**extra})
`;
    let incidentId: string | undefined;
    let ids: string[] = [];
    try {
      const collector = spawnSync("python", ["-c", code, spool], { encoding: "utf8" });
      expect(collector.status, collector.stderr).toBe(0);
      ids = (await readdir(join(spool, "events"))).map((name) => name.slice(0, -5));
      const key = Buffer.from("test-key-".repeat(4));
      await expect(
        consumeHostSpool(spool, key, async () => {
          throw new Error("database unavailable");
        })
      ).rejects.toThrow();
      expect(await readdir(join(spool, "acks"))).toHaveLength(0);
      expect(await consumeHostSpool(spool, key, persistHostEvidence)).toMatchObject({
        consumed: 6,
        invalid: 0,
        pending: 0
      });
      expect(await consumeHostSpool(spool, key, persistHostEvidence)).toMatchObject({
        consumed: 0
      });
      const events = await database.forensicEvent.findMany({
        where: { id: { in: ids } }
      });
      incidentId = events[0].incidentId ?? undefined;
      expect(new Set(events.map((item) => item.incidentId))).toEqual(
        new Set([incidentId])
      );
      expect(events.filter((item) => item.kind === "OOM")).toHaveLength(2);
      await recordWebRecovery(true, true, new Date("2026-12-01T22:10:03Z"));
      await completeForensicDiagnoses(new Date("2026-12-01T22:13:04Z"));
      vi.stubEnv("MAIL_ENABLED", "true");
      vi.stubEnv("ALERT_RECIPIENTS", "forensic-fixture@example.test");
      vi.stubEnv("APP_URL", "https://janvier.example");
      await queueForensicDeliveries();
      await queueForensicDeliveries();
      const incident = await database.forensicIncident.findUniqueOrThrow({
        where: { id: incidentId! },
        include: { deliveries: true, events: true }
      });
      expect(incident.diagnosis).toBe("OOM_CONFIRMED");
      expect(
        incident.events.filter((event) => event.kind === "WEB_RECOVERED")
      ).toHaveLength(1);
      expect(incident.events).toHaveLength(7);
      expect(incident.deliveries.map((item) => item.kind).sort()).toEqual([
        "INITIAL",
        "OOM",
        "RECOVERY",
        "REPORT"
      ]);
      expect(
        await database.emailOutbox.count({
          where: { dedupeKey: { startsWith: `forensic:${incidentId}:` } }
        })
      ).toBe(4);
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
      if (!parent.startsWith(join(tmpdir(), "janvier-circuit-")))
        throw new Error("Unexpected test path");
      await rm(parent, { recursive: true, force: true });
    }
  });
});
