export type OomEvidence = {
  id: string;
  kind: string;
  source: string;
  service: string;
  containerId: string | null;
  observedAt: Date;
  payload: unknown;
};

/**
 * Conservative connected components: ambiguous overlapping events are not
 * guessed apart. Every output group retains the IDs of its original records.
 */
export function correlateOomEvidence(input: OomEvidence[], windowMs = 20_000) {
  const evidence = input.filter((e) => e.containerId &&
    ((e.kind === "OOM" && (e.source === "KERNEL" || e.source === "CGROUP")) ||
     (e.kind === "OOM_HINT" && e.source === "DOCKER")));
  const parent = evidence.map((_, i) => i);
  const find = (i: number): number => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (let i = 0; i < evidence.length; i++) {
    for (let j = i + 1; j < evidence.length; j++) {
      const a = evidence[i], b = evidence[j];
      if (a.service !== b.service || a.containerId !== b.containerId ||
          Math.abs(a.observedAt.getTime() - b.observedAt.getTime()) > windowMs) continue;
      parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, OomEvidence[]>();
  evidence.forEach((event, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), event]));
  return [...groups.values()].map((events) => {
    const sources = events.map((e) => e.source);
    const duplicateSource = new Set(sources).size !== sources.length;
    const cgroup = events.find((e) => e.source === "CGROUP");
    const payload = cgroup?.payload;
    const delta = payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>).oomKillDelta : undefined;
    // Legacy cumulative counters cannot prove how many kills occurred between samples.
    const ambiguousCounter = !!cgroup && delta !== 1;
    const times = events.map((event) => event.observedAt.getTime());
    return {
      evidenceIds: events.map((e) => e.id).sort(),
      confirmed: events.some((e) => e.kind === "OOM"),
      ambiguous: duplicateSource || ambiguousCounter || Math.max(...times) - Math.min(...times) > windowMs,
      containerId: events[0].containerId
    };
  });
}
