export type HealthProbeResult = {
  detail: string;
  healthy: boolean;
  status: number | null;
};

type Fetcher = typeof fetch;

export async function probeHttpHealth(
  url: string,
  fetcher: Fetcher = fetch
): Promise<HealthProbeResult> {
  try {
    const response = await fetcher(url, {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(10_000)
    });
    const payload: unknown = await response.json().catch(() => null);
    const applicationHealthy =
      payload !== null &&
      typeof payload === "object" &&
      "status" in payload &&
      payload.status === "ok";
    return {
      detail: applicationHealthy
        ? "La aplicación y PostgreSQL respondieron correctamente."
        : "El endpoint no confirmó el estado de la aplicación y PostgreSQL.",
      healthy: response.ok && applicationHealthy,
      status: response.status
    };
  } catch {
    return {
      detail: "No fue posible conectar con el endpoint de salud.",
      healthy: false,
      status: null
    };
  }
}
