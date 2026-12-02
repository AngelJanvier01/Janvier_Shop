/** Evidence passed here must already come from an authenticated, trusted collector. */
export type OomEvidence = {
  kind: "OOM";
  source: "KERNEL" | "CGROUP" | "DOCKER";
  service: string;
  containerId: string;
  observedAt: string;
};

export type IncidentContext = {
  service: string;
  containerId: string | null;
  start: string;
  end: string;
  exitCode: number | null;
  localHealthy: boolean | null;
  publicHealthy: boolean | null;
};

export type Diagnosis = {
  type: "OOM_CONFIRMED" | "TUNNEL_OR_EDGE_FAILURE" | "UNKNOWN_CAUSE";
  confidence: "CONFIRMED" | "PROBABLE" | "UNKNOWN";
  evidence: OomEvidence | null;
};

function parseInstant(value: string): number {
  // An offset or Z is required; otherwise Date.parse uses local time.
  if (!/T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) {
    return Number.NaN;
  }
  return Date.parse(value);
}

/** A code 137 or HTTP error alone never establishes OOM or a root cause. */
export function classifyIncident(
  context: IncidentContext,
  evidence: readonly OomEvidence[]
): Diagnosis {
  const start = parseInstant(context.start);
  const end = parseInstant(context.end);
  const validWindow = Number.isFinite(start) && Number.isFinite(end) && start <= end;
  const match =
    validWindow && context.containerId && context.service
      ? evidence.find((item) => {
          const time = parseInstant(item.observedAt);
          return (
            item.kind === "OOM" &&
            ["KERNEL", "CGROUP", "DOCKER"].includes(item.source) &&
            item.service === context.service &&
            item.containerId === context.containerId &&
            Number.isFinite(time) &&
            time >= start &&
            time <= end
          );
        })
      : undefined;
  if (match) return { type: "OOM_CONFIRMED", confidence: "CONFIRMED", evidence: match };
  if (context.localHealthy === true && context.publicHealthy === false) {
    return { type: "TUNNEL_OR_EDGE_FAILURE", confidence: "PROBABLE", evidence: null };
  }
  return { type: "UNKNOWN_CAUSE", confidence: "UNKNOWN", evidence: null };
}
