import "dotenv/config";

import { setTimeout as wait } from "node:timers/promises";
import { lstat, readFile } from "node:fs/promises";

import { database } from "../../lib/database";
import { observeWebHealth, synchronizeOperationsMonitor } from "../../lib/monitoring/operations-monitor";
import { consumeHostSpool } from "../../lib/monitoring/host-spool";
import { persistHostEvidence, persistHttpCoverageGap, persistHttpObservation, reconcileLegacyWebIncident } from "../../lib/monitoring/forensic-store";
import { appendHttpObservation, consumeHttpSpool, HttpSpoolFullError, type HttpObservation } from "../../lib/monitoring/http-spool";
import { join } from "node:path";
import { completeForensicDiagnoses, queueForensicDeliveries } from "../../lib/monitoring/forensic-notifications";
import { pruneForensicSamples } from "../../lib/monitoring/forensic-retention";

let stopping = false;
let nextRetentionAt = 0;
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
      let observation: HttpObservation | undefined;
      if (process.env.JANVIER_FORENSICS_ENABLED === "true") {
        const root = process.env.JANVIER_FORENSIC_SPOOL;
        const keyPath = process.env.JANVIER_FORENSIC_KEY_FILE;
        if (!root || !keyPath) throw new Error("Forensic spool configuration missing");
        const keyStat = await lstat(keyPath);
        if (!keyStat.isFile() || keyStat.isSymbolicLink() || keyStat.size < 32 || keyStat.size > 4096 ||
            (process.platform !== "win32" && (keyStat.mode & 0o077) !== 0))
          throw new Error("Invalid forensic key file");
        const key = await readFile(keyPath);
        observation = await observeWebHealth();
        const httpRoot = join(root, "http");
        try { await appendHttpObservation(httpRoot, key, observation); }
        catch (error) {
          if (!(error instanceof HttpSpoolFullError)) throw error;
          observation = undefined;
          console.error(JSON.stringify({ component: "operations-monitor", outcome: "http-coverage-lost" }));
        }
        await reconcileLegacyWebIncident();
        const spool = await consumeHostSpool(root, key, persistHostEvidence);
        if (spool.invalid) console.error(JSON.stringify({ component: "operations-monitor", outcome: "invalid-evidence", count: spool.invalid }));
        allowForensicRecovery = spool.invalid === 0 && spool.pending === 0;
        await consumeHttpSpool(httpRoot, key, (id, value) =>
          persistHttpObservation(id, value, allowForensicRecovery), persistHttpCoverageGap, observation?.observedAt);
        if (!observation) continue;
      }
      const result = await synchronizeOperationsMonitor(new Date(), { observation });
      if (process.env.JANVIER_FORENSICS_ENABLED === "true") {
        if (allowForensicRecovery) await completeForensicDiagnoses(new Date());
        await queueForensicDeliveries();
        if (Date.now() >= nextRetentionAt) {
          const days = Number(process.env.JANVIER_FORENSIC_RETENTION_DAYS ?? "30");
          await pruneForensicSamples(new Date(), days);
          nextRetentionAt = Date.now() + 60 * 60_000;
        }
      }
      if (result.active || result.queued) {
        console.info(JSON.stringify({ component: "operations-monitor", ...result }));
      }
    } catch {
      console.error(
        JSON.stringify({
          component: "operations-monitor",
          message: "No fue posible completar el ciclo; verificar fuentes y configuración.",
          outcome: "iteration-failed"
        })
      );
    }
    if (!stopping) await wait(intervalMilliseconds);
  } while (!stopping);
} finally {
  await database.$disconnect();
}
