import { createHash } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { database } from "@/lib/database";
import { reconcileLegacyWebIncident, recordWebRecovery } from "@/lib/monitoring/forensic-store";

const isolated = process.env.JANVIER_FORENSIC_DB_TEST === "1" &&
  process.env.DATABASE_URL === "postgresql://janvier_test:janvier_test_only@127.0.0.1:55484/janvier_test?schema=public";

describe.skipIf(!isolated)("legacy monitor transition", () => {
  afterAll(async () => database.$disconnect());
  it("imports an active historical alert once without resending it", async () => {
    const legacyId = "fixture-legacy-active";
    const marker = createHash("sha256").update(`legacy-web-transition:v1:web-public:${legacyId}`).digest("hex");
    let incidentId: string | undefined;
    let nextIncidentId: string | undefined;
    try {
      await database.emailOutbox.create({ data: { id: legacyId, kind: "ADMIN_OPERATIONS_ALERT", status: "PENDING",
        recipient: "fixture@example.test", subject: "Ficticio", html: "", text: "",
        dedupeKey: "operations-monitor:web-public:alert:fixture:recipient",
        createdAt: new Date("2026-12-01T22:00:00Z") } });
      await reconcileLegacyWebIncident();
      await reconcileLegacyWebIncident();
      const event = await database.forensicEvent.findUniqueOrThrow({ where: { id: marker } });
      incidentId = event.incidentId!;
      expect(await database.forensicDelivery.count({ where: { incidentId, kind: "INITIAL" } })).toBe(0);
      expect(await database.emailOutbox.count({ where: { id: legacyId } })).toBe(1);
      await recordWebRecovery(true, true, new Date("2026-12-01T22:10:00Z"));
      await reconcileLegacyWebIncident();
      expect(await database.forensicIncident.count({ where: { service: "web", recoveredAt: null } })).toBe(0);
      expect(await database.forensicDelivery.count({ where: { incidentId, kind: "RECOVERY" } })).toBe(1);
      await database.emailOutbox.create({ data: { id: "fixture-legacy-next", kind: "ADMIN_OPERATIONS_ALERT", status: "PENDING",
        recipient: "fixture@example.test", subject: "Ficticio", html: "", text: "",
        dedupeKey: "operations-monitor:web-public:alert:next:recipient",
        createdAt: new Date("2026-12-01T23:00:00Z") } });
      await reconcileLegacyWebIncident();
      const next = await database.forensicIncident.findFirstOrThrow({ where: { service: "web", recoveredAt: null } });
      nextIncidentId = next.id;
      expect(nextIncidentId).not.toBe(incidentId);
      expect(await database.forensicDelivery.count({ where: { incidentId: nextIncidentId, kind: "INITIAL" } })).toBe(0);
    } finally {
      if (incidentId) {
        await database.forensicEvent.deleteMany({ where: { incidentId } });
        await database.forensicIncident.delete({ where: { id: incidentId } });
      }
      if (nextIncidentId) {
        await database.forensicEvent.deleteMany({ where: { incidentId: nextIncidentId } });
        await database.forensicIncident.delete({ where: { id: nextIncidentId } });
      }
      await database.emailOutbox.deleteMany({ where: { id: { in: [legacyId, "fixture-legacy-next"] } } });
    }
  });
});
