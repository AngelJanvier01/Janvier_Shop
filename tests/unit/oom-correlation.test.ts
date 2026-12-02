import { describe, expect, it } from "vitest";
import { correlateOomEvidence, type OomEvidence } from "@/lib/monitoring/oom-correlation";

function event(id: string, source: string, second: number, payload: unknown = {}): OomEvidence {
  return { id, source, kind: source === "DOCKER" ? "OOM_HINT" : "OOM", service: "web",
    containerId: "a".repeat(64), observedAt: new Date(Date.UTC(2026, 11, 1, 22, 9, second)), payload };
}

describe("OOM correlation", () => {
  it("retains all three sources while counting two separate physical events", () => {
    const groups = correlateOomEvidence([
      event("k1", "KERNEL", 2), event("d1", "DOCKER", 3), event("c1", "CGROUP", 8, { oomKillDelta: 1 }),
      event("k2", "KERNEL", 55), event("d2", "DOCKER", 56), event("c2", "CGROUP", 59, { oomKillDelta: 1 })
    ]);
    expect(groups.filter((g) => g.confirmed && !g.ambiguous)).toHaveLength(2);
    expect(groups.flatMap((g) => g.evidenceIds).sort()).toEqual(["c1", "c2", "d1", "d2", "k1", "k2"]);
  });
  it("does not guess when multiple kills or overlapping kernels are possible", () => {
    const groups = correlateOomEvidence([event("k1", "KERNEL", 2), event("k2", "KERNEL", 3),
      event("c", "CGROUP", 8, { oomKillDelta: 2 })]);
    expect(groups).toHaveLength(1);
    expect(groups[0].ambiguous).toBe(true);
    expect(correlateOomEvidence([event("legacy", "CGROUP", 8, { oomKillCount: 2 })])[0].ambiguous).toBe(true);
    expect(correlateOomEvidence([event("hint", "DOCKER", 8)])[0].confirmed).toBe(false);
  });
});
