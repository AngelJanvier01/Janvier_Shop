import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { database } from "@/lib/database";
import { appendHttpObservation, consumeHttpSpool } from "@/lib/monitoring/http-spool";
import { persistHttpObservation } from "@/lib/monitoring/forensic-store";

const isolated = process.env.JANVIER_FORENSIC_DB_TEST === "1" &&
  process.env.DATABASE_URL === "postgresql://janvier_test:janvier_test_only@127.0.0.1:55484/janvier_test?schema=public";

describe.skipIf(!isolated)("HTTP replay in disposable PostgreSQL", () => {
  afterAll(async () => database.$disconnect());
  it("commits failures and recovery once, including a crash before file deletion", async () => {
    const root = await mkdtemp(join(tmpdir(), "janvier-http-integration-"));
    const key = Buffer.from("synthetic-test-key-32-bytes-only!");
    const at = new Date("2026-12-01T22:09:02.000Z");
    const failed = { observedAt: at.toISOString(), localHealthy: false, publicHealthy: false,
      localStatus: 503, publicStatus: 502 };
    const recovered = { ...failed, observedAt: "2026-12-01T22:10:03.000Z", localHealthy: true,
      publicHealthy: true, localStatus: 200, publicStatus: 200 };
    let incidentId: string | undefined;
    try {
      await appendHttpObservation(root, key, failed);
      await appendHttpObservation(root, key, recovered);
      await expect(consumeHttpSpool(root, key, async () => {
        const unavailable = new Client({ connectionString:
          "postgresql://janvier_test:janvier_test_only@127.0.0.1:55485/janvier_test", connectionTimeoutMillis: 1000 });
        try { await unavailable.connect(); } finally { await unavailable.end(); }
      })).rejects.toThrow();
      expect((await readdir(root)).filter((n) => n.endsWith(".json"))).toHaveLength(2);
      await expect(consumeHttpSpool(root, key, async (id, value) => {
        await persistHttpObservation(id, value, true);
        throw Error("simulated crash after commit");
      })).rejects.toThrow();
      expect((await readdir(root)).filter((n) => n.endsWith(".json"))).toHaveLength(2);
      await consumeHttpSpool(root, key, (id, value) => persistHttpObservation(id, value, true));
      const incident = await database.forensicIncident.findFirstOrThrow({ where: { service: "web", openedAt: at } });
      incidentId = incident.id;
      expect(incident.recoveredAt?.toISOString()).toBe(recovered.observedAt);
      expect(await database.forensicEvent.count({ where: { incidentId } })).toBe(2);
      expect(await database.forensicDelivery.count({ where: { incidentId } })).toBe(2);
    } finally {
      if (incidentId) {
        await database.forensicEvent.deleteMany({ where: { incidentId } });
        await database.forensicIncident.delete({ where: { id: incidentId } });
      }
      await rm(root, { recursive: true, force: true });
    }
  });
});
