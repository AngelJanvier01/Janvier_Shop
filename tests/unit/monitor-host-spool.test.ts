import { createHash, createHmac } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { consumeHostSpool, verifyHostEnvelope } from "../../lib/monitoring/host-spool";

const key = Buffer.from("test-key-".repeat(4));
const event = {
  kind: "OOM",
  source: "CGROUP",
  service: "web",
  containerId: "a".repeat(64),
  observedAt: "2026-12-01T22:09:02Z",
  oomKillCount: 1
};

function envelope(value: object) {
  const payload = Buffer.from(JSON.stringify(value));
  const name = createHash("sha256").update(payload).digest("hex");
  const signature = createHmac("sha256", key).update(payload).digest("hex");
  return {
    name,
    bytes: Buffer.from(
      JSON.stringify({ id: name, payload: payload.toString("base64"), signature })
    )
  };
}

describe("authenticated host spool", () => {
  it("rejects modified, unsigned or unsupported evidence", () => {
    const valid = envelope(event);
    expect(verifyHostEnvelope(valid.name, valid.bytes, key)).toMatchObject(event);
    expect(() => verifyHostEnvelope(valid.name, valid.bytes, Buffer.alloc(32))).toThrow();
    const unsafe = envelope({ ...event, authorization: "Bearer secret" });
    expect(() => verifyHostEnvelope(unsafe.name, unsafe.bytes, key)).toThrow();
    const unconfirmed = envelope({ ...event, source: "DOCKER" });
    expect(() => verifyHostEnvelope(unconfirmed.name, unconfirmed.bytes, key)).toThrow();
  });

  it("does not acknowledge failed persistence and skips authenticated acknowledgements", async () => {
    const root = await mkdtemp(join(tmpdir(), "janvier-spool-"));
    try {
      await mkdir(join(root, "events"));
      await mkdir(join(root, "acks"));
      const valid = envelope(event);
      await writeFile(join(root, "events", valid.name + ".json"), valid.bytes);
      await expect(
        consumeHostSpool(root, key, async () => {
          throw new Error("database unavailable");
        })
      ).rejects.toThrow();
      expect(await readdir(join(root, "acks"))).toHaveLength(0);
      let committed = 0;
      expect(
        await consumeHostSpool(root, key, async () => {
          committed++;
        })
      ).toMatchObject({ consumed: 1 });
      expect(
        await readFile(join(root, "acks", valid.name + ".ack"), "utf8")
      ).toHaveLength(64);
      expect(
        await consumeHostSpool(root, key, async () => {
          committed++;
        })
      ).toMatchObject({ consumed: 0 });
      expect(committed).toBe(1);
    } finally {
      if (!root.startsWith(join(tmpdir(), "janvier-spool-")))
        throw new Error("Unexpected test path");
      await rm(root, { recursive: true, force: true });
    }
  });
});
