export type PressureLevel = "NORMAL" | "WARNING" | "CRITICAL";
export type PressureConfig = {
  warning: number;
  critical: number;
  warningRecovery: number;
  criticalRecovery: number;
  consecutive: number;
};
export type PressureState = {
  level: PressureLevel;
  candidate: PressureLevel | null;
  count: number;
};
export const defaultPressureConfig: PressureConfig = {
  warning: 0.75,
  critical: 0.9,
  warningRecovery: 0.7,
  criticalRecovery: 0.85,
  consecutive: 3
};

/** Missing or invalid samples do not imply recovery. State persistence belongs to the monitor. */
export function evaluateMemoryPressure(
  state: PressureState,
  usedBytes: number | null,
  limitBytes: number | null,
  config: PressureConfig = defaultPressureConfig
): PressureState {
  const { warning, critical, warningRecovery, criticalRecovery, consecutive } = config;
  if (!(
    0 <= warningRecovery &&
    warningRecovery < warning &&
    warning < critical &&
    warning <= criticalRecovery &&
    criticalRecovery < critical &&
    critical <= 1 &&
    Number.isInteger(consecutive) &&
    consecutive > 0
  ))
    throw new Error("Invalid pressure thresholds");
  if (
    usedBytes === null ||
    limitBytes === null ||
    !Number.isFinite(usedBytes) ||
    !Number.isFinite(limitBytes) ||
    usedBytes < 0 ||
    limitBytes <= 0
  ) {
    return { ...state, candidate: null, count: 0 };
  }
  const ratio = usedBytes / limitBytes;
  let target: PressureLevel = state.level;
  if (ratio >= critical) target = "CRITICAL";
  else if (state.level === "CRITICAL" && ratio >= criticalRecovery) target = "CRITICAL";
  else if (ratio >= warning) target = "WARNING";
  else if (state.level !== "NORMAL" && ratio >= warningRecovery) target = "WARNING";
  else target = "NORMAL";
  if (target === state.level) return { level: state.level, candidate: null, count: 0 };
  const count = state.candidate === target ? state.count + 1 : 1;
  return count >= consecutive
    ? { level: target, candidate: null, count: 0 }
    : { level: state.level, candidate: target, count };
}
