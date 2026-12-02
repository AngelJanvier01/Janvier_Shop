export type SeasonalConfig = {
  mode: "OFF" | "AUTO" | "MANUAL";
  start: string;
  end: string;
  timeZone: string;
  welcome: boolean;
  snow: boolean;
  intensity: "low" | "medium";
  previewInDevelopment: boolean;
};

export const seasonalConfig: SeasonalConfig = {
  mode: "OFF",
  start: "12-01",
  end: "01-06",
  timeZone: "America/Mexico_City",
  welcome: true,
  snow: true,
  intensity: "low",
  previewInDevelopment: true
};

export function isSeasonActive(
  config: SeasonalConfig,
  day = new Date(),
  preview = false
) {
  if (preview) return true;
  if (config.mode !== "AUTO") return config.mode === "MANUAL";
  const local = new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    day: "2-digit",
    timeZone: config.timeZone
  }).formatToParts(day);
  const monthDay =
    local.find(({ type }) => type === "month")?.value +
    "-" +
    local.find(({ type }) => type === "day")?.value;
  return config.start <= config.end
    ? monthDay >= config.start && monthDay <= config.end
    : monthDay >= config.start || monthDay <= config.end;
}

const publicSeasonalPaths = new Set([
  "/",
  "/estudio",
  "/soluciones",
  "/acerca",
  "/proyectos",
  "/laboratorio",
  "/laboratorio/herramientas",
  "/laboratorio/herramientas/raid",
  "/laboratorio/experimentos",
  "/laboratorio/experimentos/orbitas-ascii",
  "/suministro"
]);

export function allowsSeasonalDecoration(path: string) {
  return publicSeasonalPaths.has(path);
}
