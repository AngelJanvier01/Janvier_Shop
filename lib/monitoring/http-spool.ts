import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, readdir, unlink } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { z } from "zod";

const observationSchema = z.object({
  observedAt: z.string().datetime(),
  localHealthy: z.boolean().nullable(),
  publicHealthy: z.boolean().nullable(),
  localStatus: z.number().int().min(100).max(599).nullable(),
  publicStatus: z.number().int().min(100).max(599).nullable()
}).strict();
export type HttpObservation = z.infer<typeof observationSchema>;
const filename = /^[a-f0-9]{64}\.json$/;
const maxFiles = 4096;
export class HttpSpoolFullError extends Error {}

async function directory(root: string) {
  if (!isAbsolute(root)) throw new Error("HTTP spool path must be absolute");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const stat = await lstat(root);
  if (!stat.isDirectory() || stat.isSymbolicLink() ||
      (process.platform !== "win32" && (stat.mode & 0o077) !== 0))
    throw new Error("HTTP spool must be a private directory");
  // A process killed between publication and unlink can leave a temporary link.
  // This spool permits one writer; never remove recent or unexpected files.
  let removed = false;
  for (const name of await readdir(root)) {
    if (!/^\.tmp-[a-f0-9]{32}$/.test(name)) continue;
    const path = join(root, name);
    try {
      const file = await lstat(path);
      if (file.isFile() && !file.isSymbolicLink() && Date.now() - file.mtimeMs > 3_600_000) {
        await unlink(path);
        removed = true;
      }
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  if (removed) await syncDirectory(root);
}

async function syncDirectory(root: string) {
  if (process.platform === "win32") return;
  const handle = await open(root, constants.O_RDONLY);
  try { await handle.sync(); } finally { await handle.close(); }
}

/** Append before accessing PostgreSQL. A full spool never discards pending records. */
export async function appendHttpObservation(root: string, key: Buffer, value: HttpObservation, limit = maxFiles) {
  if (key.length < 32 || !Number.isInteger(limit) || limit < 1 || limit > maxFiles) throw new Error("Invalid spool configuration");
  await directory(root);
  const payload = Buffer.from(JSON.stringify(observationSchema.parse(value)), "utf8");
  const id = createHash("sha256").update(payload).digest("hex");
  const signature = createHmac("sha256", key).update(payload).digest("hex");
  const names = (await readdir(root)).filter((name) => filename.test(name));
  if (names.length >= limit && !names.includes(id + ".json")) {
    // A separate durable marker survives the full queue; it must be investigated.
    try {
      const marker = await open(join(root, "coverage-gap.pending"), "wx", 0o600);
      const signature = createHmac("sha256", key).update("http-gap:" + value.observedAt).digest("hex");
      try { await marker.writeFile(JSON.stringify({ start: value.observedAt, signature })); await marker.sync(); }
      finally { await marker.close(); }
      await syncDirectory(root);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    throw new HttpSpoolFullError("HTTP spool full; coverage lost");
  }
  const temp = join(root, `.tmp-${randomBytes(16).toString("hex")}`);
  const handle = await open(temp, "wx", 0o600);
  try {
    await handle.writeFile(JSON.stringify({ payload: payload.toString("base64"), signature }));
    await handle.sync();
  } finally { await handle.close(); }
  try {
    // Hard-link publication is atomic and does not overwrite existing evidence.
    const { link } = await import("node:fs/promises");
    try { await link(temp, join(root, id + ".json")); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    await syncDirectory(root);
  } finally { await unlink(temp); }
  return id;
}

/** Remove an authenticated item only after the transaction commits. */
export async function consumeHttpSpool(root: string, key: Buffer,
  persist: (id: string, value: HttpObservation) => Promise<void>,
  persistGap?: (id: string, start: string, end: string) => Promise<void>,
  coverageResumedAt?: string) {
  if (key.length < 32) throw new Error("Invalid spool key");
  await directory(root);
  const names = (await readdir(root)).filter((name) => filename.test(name));
  if (names.length > maxFiles) throw new Error("HTTP spool exceeds bound");
  const pending: { name: string; id: string; value: HttpObservation }[] = [];
  for (const name of names) {
    const path = join(root, name);
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 2048)
      throw new Error("Invalid HTTP evidence file");
    const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    let raw: Buffer;
    try { raw = await file.readFile(); } finally { await file.close(); }
    const envelope = z.object({ payload: z.string().max(1024), signature: z.string().regex(/^[a-f0-9]{64}$/) }).strict().parse(JSON.parse(raw.toString("utf8")));
    const bytes = Buffer.from(envelope.payload, "base64");
    const id = createHash("sha256").update(bytes).digest("hex");
    const expected = createHmac("sha256", key).update(bytes).digest();
    if (bytes.toString("base64") !== envelope.payload || name !== id + ".json" ||
        !timingSafeEqual(expected, Buffer.from(envelope.signature, "hex")))
      throw new Error("HTTP evidence authentication failed");
    pending.push({ name, id, value: observationSchema.parse(JSON.parse(bytes.toString("utf8"))) });
  }
  pending.sort((a, b) => a.value.observedAt.localeCompare(b.value.observedAt) || a.id.localeCompare(b.id));
  for (const item of pending) {
    await persist(item.id, item.value);
    await unlink(join(root, item.name));
    await syncDirectory(root);
  }
  if (persistGap && coverageResumedAt) {
    const gap = join(root, "coverage-gap.pending");
    try {
      const stat = await lstat(gap);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 256) throw new Error("Invalid HTTP gap marker");
      const handle = await open(gap, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
      let marker: { start: string; signature: string };
      try { marker = z.object({ start: z.string().datetime(), signature: z.string().regex(/^[a-f0-9]{64}$/) }).strict().parse(JSON.parse((await handle.readFile()).toString("utf8"))); }
      finally { await handle.close(); }
      const expected = createHmac("sha256", key).update("http-gap:" + marker.start).digest();
      if (!timingSafeEqual(expected, Buffer.from(marker.signature, "hex"))) throw new Error("HTTP gap authentication failed");
      const start = marker.start;
      const end = z.string().datetime().parse(coverageResumedAt);
      if (Date.parse(end) < Date.parse(start)) throw new Error("Invalid HTTP gap interval");
      const id = createHash("sha256").update("http-gap:" + start).digest("hex");
      await persistGap(id, start, end);
      await unlink(gap);
      await syncDirectory(root);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return { consumed: pending.length };
}
