import { describe, expect, it, vi } from "vitest";
import {
  readTurnstileConfiguration,
  verifyDiagnosticChallenge
} from "@/lib/diagnostics/turnstile";

const environment = {
  TURNSTILE_MODE: "required",
  TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  TURNSTILE_HOSTNAME: "example.test"
};

describe("diagnostic Turnstile", () => {
  it("defaults to off and rejects an explicitly protected but partial configuration", async () => {
    expect(readTurnstileConfiguration({})).toEqual({ mode: "off" });
    const config = readTurnstileConfiguration({
      ...environment,
      TURNSTILE_SECRET_KEY: ""
    });
    expect(await verifyDiagnosticChallenge("contact", "token", config)).toBe(
      "unavailable"
    );
    expect(
      readTurnstileConfiguration({ ...environment, NODE_ENV: "production" })
    ).toEqual({ mode: "invalid" });
  });

  it("requires a successful Siteverify response for the same host and action", async () => {
    const config = readTurnstileConfiguration(environment);
    const request = vi.fn<typeof fetch>();
    const reply = (hostname: string, action: string) =>
      Response.json({ success: true, hostname, action });
    request.mockResolvedValueOnce(reply("example.test", "contact"));
    request.mockResolvedValueOnce(reply("another.test", "contact"));
    request.mockResolvedValueOnce(reply("example.test", "diagnostic"));
    request.mockResolvedValueOnce(
      Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] })
    );
    request.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    await expect(verifyDiagnosticChallenge("contact", "", config, request)).resolves.toBe(
      "rejected"
    );
    for (const result of [
      "accepted",
      "rejected",
      "rejected",
      "rejected",
      "unavailable"
    ]) {
      await expect(
        verifyDiagnosticChallenge("contact", "token", config, request)
      ).resolves.toBe(result);
    }
    expect(request).toHaveBeenCalledTimes(5);
    expect(request.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
