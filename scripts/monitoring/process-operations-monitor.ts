import "dotenv/config";

import { setTimeout as wait } from "node:timers/promises";
import { readFile } from "node:fs/promises";

import { database } from "../../lib/database";
import { synchronizeOperationsMonitor } from "../../lib/monitoring/operations-monitor";
import { consumeHostSpool } from "../../lib/monitoring/host-spool";
import { persistHostEvidence } from "../../lib/monitoring/forensic-store";
import { completeForensicDiagnoses, queueForensicDeliveries } from "../../lib/monitoring/forensic-notifications";

let stopping = false;
process.once("SIGINT", () => {
  stopping = true;
});
process.once("SIGTERM", () => {
  stopping = true;
});

const configuredInterval = Number(process.env.OPERATIONS_MONITOR_INTERVAL_SECONDS ?? "60");
const intervalMilliseconds =
  Number.isFinite(configuredInterval) && configuredInterval >= 30
    ? configuredInterval * 1_000
    : 60_000;

try {
  do {
    try {
      let allowForensicRecovery = false;
      if (process.env.JANVIER_FORENSICS_ENABLED === "true") {
        const root = process.env.JANVIER_FORENSIC_SPOOL;
        const keyPath = process.env.JANVIER_FORENSIC_KEY_FILE;
        if (!root || !keyPath) throw new Error("Forensic spool configuration missing");
        const key = await readFile(keyPath);
        const spool = await consumeHostSpool(root, key, persistHostEvidence);
        if (spool.invalid) console.error(JSON.stringify({ component: "operations-monitor", outcome: "invalid-evidence", count: spool.invalid }));
        allowForensicRecovery = spool.invalid === 0 && spool.pending === 0;
      }
      const result = await synchronizeOperationsMonitor(new Date(), { allowForensicRecovery });
      if (process.env.JANVIER_FORENSICS_ENABLED === "true") {
        if (allowForensicRecovery) await completeForensicDiagnoses(new Date());
        await queueForensicDeliveries();
      }
      if (result.active || result.queued) {
        console.info(JSON.stringify({ component: "operations-monitor", ...result }));
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          component: "operations-monitor",
          message: error instanceof Error ? error.message : "Error desconocido",
          outcome: "iteration-failed"
        })
      );
    }
    if (!stopping) await wait(intervalMilliseconds);
  } while (!stopping);
} finally {
  await database.$disconnect();
}
