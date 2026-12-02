import { mkdtemp, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appendHttpObservation, consumeHttpSpool } from "@/lib/monitoring/http-spool";

const key = Buffer.from("synthetic-test-key-32-bytes-only!");
const failed = { observedAt: "2026-12-01T22:09:02.000Z", localHealthy: false,
  publicHealthy: false, localStatus: 503, publicStatus: 502 };
const recovered = { ...failed, observedAt: "2026-12-01T22:10:03.000Z",
  localHealthy: true, publicHealthy: true, localStatus: 200, publicStatus: 200 };

describe("durable HTTP observations", () => {
  it("retains failures while the database is down and replays in order after restart", async () => {
    const root = await mkdtemp(join(tmpdir(), "janvier-http-"));
    try {
      await appendHttpObservation(root, key, failed);
      await appendHttpObservation(root, key, recovered);
      await expect(consumeHttpSpool(root, key, async () => { throw Error("database unavailable"); })).rejects.toThrow();
      expect((await readdir(root)).filter((n) => n.endsWith(".json"))).toHaveLength(2);
      const received: string[] = [];
      await consumeHttpSpool(root, key, async (_id, value) => { received.push(value.observedAt); });
      expect(received).toEqual([failed.observedAt, recovered.observedAt]);
      expect((await consumeHttpSpool(root, key, async () => { throw Error("unexpected"); })).consumed).toBe(0);
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  it("rejects altered or unauthenticated records without removing them", async () => {
    const root = await mkdtemp(join(tmpdir(), "janvier-http-"));
    try {
      await appendHttpObservation(root, key, failed);
      const name = (await readdir(root)).find((entry) => entry.endsWith(".json"))!;
      const path = join(root, name);
      const envelope = JSON.parse(await readFile(path, "utf8"));
      envelope.signature = "0".repeat(64);
      await writeFile(path, JSON.stringify(envelope));
      await expect(consumeHttpSpool(root, key, async () => {})).rejects.toThrow("authentication");
      expect(await readdir(root)).toContain(name);
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  it("retains and later reconciles a signed coverage gap when full", async () => {
    const root = await mkdtemp(join(tmpdir(), "janvier-http-"));
    try {
      await appendHttpObservation(root, key, failed, 1);
      await expect(appendHttpObservation(root, key, recovered, 1)).rejects.toThrow("coverage lost");
      expect(await readdir(root)).toContain("coverage-gap.pending");
      const resumedAt = "2026-12-01T22:11:03.000Z";
      await consumeHttpSpool(root, key, async () => {}, async () => { throw Error("must wait for capture"); });
      expect(await readdir(root)).toContain("coverage-gap.pending");
      await appendHttpObservation(root, key, { ...recovered, observedAt: resumedAt });
      await expect(consumeHttpSpool(root, key, async () => {}, async () => { throw Error("database down"); }, resumedAt)).rejects.toThrow();
      expect(await readdir(root)).toContain("coverage-gap.pending");
      const gaps: string[] = [];
      await consumeHttpSpool(root, key, async () => {}, async (_id, start) => { gaps.push(start); }, resumedAt);
      expect(gaps).toEqual([recovered.observedAt]);
      expect(await readdir(root)).not.toContain("coverage-gap.pending");
    } finally { await rm(root, { recursive: true, force: true }); }
  });

  it("removes only stale temporary files left by an interrupted writer", async () => {
    const root = await mkdtemp(join(tmpdir(), "janvier-http-"));
    try {
      const stale = ".tmp-" + "a".repeat(32);
      const recent = ".tmp-" + "b".repeat(32);
      await writeFile(join(root, stale), "stale");
      await writeFile(join(root, recent), "recent");
      const old = new Date(Date.now() - 7_200_000);
      await utimes(join(root, stale), old, old);
      await appendHttpObservation(root, key, failed);
      expect(await readdir(root)).not.toContain(stale);
      expect(await readdir(root)).toContain(recent);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});
