import "dotenv/config";

import { setTimeout as wait } from "node:timers/promises";

import { database } from "../../lib/database";
import { synchronizeOperationsMonitor } from "../../lib/monitoring/operations-monitor";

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
      const result = await synchronizeOperationsMonitor();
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
