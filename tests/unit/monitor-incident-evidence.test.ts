import { describe, expect, it } from "vitest";
import {
  classifyIncident,
  type IncidentContext,
  type OomEvidence
} from "../../lib/monitoring/incident-evidence";
import {
  defaultPressureConfig,
  evaluateMemoryPressure,
  type PressureState
} from "../../lib/monitoring/memory-pressure";

const incident: IncidentContext = {
  service: "web",
  containerId: "abc123",
  start: "2026-12-01T22:08:00Z",
  end: "2026-12-01T22:12:00Z",
  exitCode: 137,
  localHealthy: null,
  publicHealthy: false
};
const oom: OomEvidence = {
  kind: "OOM",
  source: "KERNEL",
  service: "web",
  containerId: "abc123",
  observedAt: "2026-12-01T22:09:02Z"
};
describe("incident evidence classification", () => {
  it("requires matching service, container and UTC window for OOM", () => {
    expect(classifyIncident(incident, [oom])).toMatchObject({
      type: "OOM_CONFIRMED",
      confidence: "CONFIRMED"
    });
    for (const item of [
      { ...oom, containerId: "other" },
      { ...oom, service: "database" },
      { ...oom, observedAt: "2026-12-01T22:30:00Z" }
    ]) {
      expect(classifyIncident(incident, [item]).type).toBe("UNKNOWN_CAUSE");
    }
  });
  it("does not call HTTP failure or exit 137 an OOM", () => {
    expect(classifyIncident(incident, [])).toMatchObject({
      type: "UNKNOWN_CAUSE",
      confidence: "UNKNOWN"
    });
    expect(classifyIncident({ ...incident, localHealthy: true }, [])).toMatchObject({
      type: "TUNNEL_OR_EDGE_FAILURE",
      confidence: "PROBABLE"
    });
  });
  it("rejects invalid time windows and missing container identity", () => {
    expect(classifyIncident({ ...incident, start: "invalid" }, [oom]).confidence).toBe(
      "UNKNOWN"
    );
    expect(classifyIncident({ ...incident, containerId: null }, [oom]).confidence).toBe(
      "UNKNOWN"
    );
    expect(
      classifyIncident(incident, [{ ...oom, observedAt: "2026-12-01T22:09:02" }])
        .confidence
    ).toBe("UNKNOWN");
  });
});
describe("memory pressure", () => {
  const initial: PressureState = { level: "NORMAL", candidate: null, count: 0 };
  const samples = (state: PressureState, used: number | null, count = 3) => {
    for (let i = 0; i < count; i++) state = evaluateMemoryPressure(state, used, 100);
    return state;
  };
  it("requires consecutive samples at 75% and 90%, with hysteresis", () => {
    let state = samples(initial, 75, 2);
    expect(state.level).toBe("NORMAL");
    state = samples(state, 75, 1);
    expect(state.level).toBe("WARNING");
    state = samples(state, 90);
    expect(state.level).toBe("CRITICAL");
    expect(samples(state, 86).level).toBe("CRITICAL");
    state = samples(state, 80);
    expect(state.level).toBe("WARNING");
    expect(samples(state, 72).level).toBe("WARNING");
    expect(samples(state, 69).level).toBe("NORMAL");
  });
  it("does not interpret missing samples as zero or carry consecutive counts across gaps", () => {
    const state = samples(initial, 90, 2);
    expect(samples(state, null, 1)).toEqual(initial);
    expect(samples({ ...initial, level: "CRITICAL" }, null).level).toBe("CRITICAL");
  });
  it("rejects invalid thresholds", () => {
    expect(() =>
      evaluateMemoryPressure(initial, 20, 100, {
        ...defaultPressureConfig,
        warningRecovery: 0.8
      })
    ).toThrow();
  });
});
