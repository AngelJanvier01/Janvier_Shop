import { describe, expect, it, vi } from "vitest";

import { probeHttpHealth } from "../../lib/monitoring/health-probe";

describe("operations monitor health probe", () => {
  it("requires both HTTP success and the application health payload", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ service: "janvier-v2", status: "ok" }));

    await expect(
      probeHttpHealth("https://janvier.example/api/health", fetcher)
    ).resolves.toMatchObject({
      healthy: true,
      status: 200
    });
  });

  it("reports HTTP failures without throwing", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ service: "janvier-v2", status: "unavailable" }, { status: 503 })
      );

    await expect(
      probeHttpHealth("https://janvier.example/api/health", fetcher)
    ).resolves.toMatchObject({
      healthy: false,
      status: 503
    });
  });

  it("reports connection failures without leaking the exception", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("connection refused"));

    await expect(
      probeHttpHealth("https://janvier.example/api/health", fetcher)
    ).resolves.toEqual({
      detail: "No fue posible conectar con el endpoint de salud.",
      healthy: false,
      status: null
    });
  });
});
