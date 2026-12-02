import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

const id = /^[a-f0-9]{64}$/;
const timestamp = z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/);
const nonnegative = z.number().int().nonnegative().safe();
const evidenceSchema = z
  .object({
    kind: z.enum([
      "OOM",
      "OOM_HINT",
      "CONTAINER_DIE",
      "CONTAINER_START",
      "MEMORY",
      "HOST",
      "HOST_REBOOT",
      "COVERAGE_GAP"
    ]),
    source: z.enum(["CGROUP", "KERNEL", "DOCKER", "HOST", "COLLECTOR"]),
    service: z.enum(["web", "database", "operations-monitor", "email-worker", "host"]),
    containerId: z.string().regex(id).optional(),
    observedAt: timestamp,
    coverageStart: timestamp.optional(),
    coverageEnd: timestamp.optional(),
    bootId: z.string().uuid().optional(),
    pid: nonnegative.optional(),
    exitCode: nonnegative.optional(),
    memoryCurrent: nonnegative.optional(),
    memoryPeak: nonnegative.optional(),
    memoryLimit: nonnegative.optional(),
    swapCurrent: nonnegative.optional(),
    oomKillCount: nonnegative.optional(),
    oomKillDelta: nonnegative.optional(),
    hostMemoryTotal: nonnegative.optional(),
    hostMemoryAvailable: nonnegative.optional(),
    hostSwapTotal: nonnegative.optional(),
    hostSwapFree: nonnegative.optional(),
    hostUptimeSeconds: nonnegative.optional()
  })
  .strict()
  .refine((event) => Number.isFinite(Date.parse(event.observedAt)))
  .refine(
    (event) =>
      event.kind !== "OOM" ||
      (!!event.containerId &&
        ((event.source === "CGROUP" && event.oomKillCount !== undefined) ||
          (event.source === "KERNEL" && event.pid !== undefined)))
  );

export type HostEvidence = z.infer<typeof evidenceSchema>;

async function validAck(path: string, name: string, key: Buffer) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== 64) return false;
    const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    try {
      const actual = await file.readFile();
      const expected = Buffer.from(
        createHmac("sha256", key)
          .update("ack:" + name)
          .digest("hex")
      );
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    } finally {
      await file.close();
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

const envelopeSchema = z
  .object({
    id: z.string().regex(id),
    payload: z.string().max(1368),
    signature: z.string().regex(id)
  })
  .strict();

/** Authenticity requires the private shared key and a spool inaccessible to other writers. */
export function verifyHostEnvelope(
  name: string,
  bytes: Buffer,
  key: Buffer
): HostEvidence {
  if (!id.test(name) || key.length < 32 || bytes.length > 2048)
    throw new Error("Invalid evidence envelope");
  const envelope = envelopeSchema.parse(JSON.parse(bytes.toString("utf8")));
  const payload = Buffer.from(envelope.payload, "base64");
  if (payload.toString("base64") !== envelope.payload)
    throw new Error("Invalid encoding");
  const hash = createHash("sha256").update(payload).digest("hex");
  const expected = createHmac("sha256", key).update(payload).digest();
  const provided = Buffer.from(envelope.signature, "hex");
  if (hash !== name || hash !== envelope.id || !timingSafeEqual(expected, provided))
    throw new Error("Evidence authentication failed");
  return evidenceSchema.parse(JSON.parse(payload.toString("utf8")));
}

/** Ack follows the consumer's durable commit; failures remain available for retry. */
export async function consumeHostSpool(
  root: string,
  key: Buffer,
  persist: (id: string, event: HostEvidence) => Promise<void>,
  limit = 100
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500 || key.length < 32)
    throw new Error("Invalid spool configuration");
  const eventsPath = join(root, "events");
  const acksPath = join(root, "acks");
  for (const directory of [root, eventsPath, acksPath]) {
    const stat = await lstat(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new Error("Unsafe spool directory");
  }
  const names = (await readdir(eventsPath)).filter((name) =>
    /^[a-f0-9]{64}\.json$/.test(name)
  );
  if (names.length > 4096) throw new Error("Spool exceeds configured bound");
  const entries: { name: string; event: HostEvidence }[] = [];
  let invalid = 0;
  for (const file of names) {
    const name = file.slice(0, -5);
    try {
      if (await validAck(join(acksPath, name + ".ack"), name, key)) continue;
      const path = join(eventsPath, file);
      const fileStat = await lstat(path);
      if (!fileStat.isFile() || fileStat.isSymbolicLink() || fileStat.size > 2048)
        throw new Error("Unsafe evidence file");
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
      try {
        entries.push({
          name,
          event: verifyHostEnvelope(name, await handle.readFile(), key)
        });
      } finally {
        await handle.close();
      }
    } catch {
      invalid++;
    }
  }
  entries.sort(
    (a, b) =>
      a.event.observedAt.localeCompare(b.event.observedAt) || a.name.localeCompare(b.name)
  );
  let consumed = 0;
  for (const { name, event } of entries.slice(0, limit)) {
    await persist(name, event);
    const signature = createHmac("sha256", key)
      .update("ack:" + name)
      .digest("hex");
    try {
      const file = await open(join(acksPath, name + ".ack"), "wx", 0o600);
      try {
        await file.writeFile(signature, "ascii");
        await file.sync();
      } finally {
        await file.close();
      }
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "EEXIST" ||
        !(await validAck(join(acksPath, name + ".ack"), name, key))
      )
        throw error;
    }
    consumed++;
  }
  return { consumed, invalid, total: names.length, pending: entries.length - consumed };
}
