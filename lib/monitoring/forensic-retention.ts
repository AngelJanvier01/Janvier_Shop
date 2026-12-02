import { database } from "@/lib/database";

/** Retain incident transitions and OOM evidence; trim only old routine samples. */
export async function pruneForensicSamples(now: Date, days = 30) {
  if (!Number.isInteger(days) || days < 7 || days > 365)
    throw new Error("Invalid forensic retention period");
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  return database.$executeRaw`
    DELETE FROM "ForensicEvent" WHERE "id" IN (
      SELECT "id" FROM "ForensicEvent"
      WHERE ("kind" IN ('MEMORY', 'HOST') OR ("kind" = 'WEB_PROBE' AND "incidentId" IS NULL)) AND "observedAt" < ${cutoff}
      ORDER BY "observedAt" ASC LIMIT 5000
    )
  `;
}
