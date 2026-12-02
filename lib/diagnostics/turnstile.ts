export type DiagnosticAction = "contact" | "diagnostic";

type TurnstileConfiguration =
  | { mode: "off" | "invalid" }
  | { mode: "required"; siteKey: string; secretKey: string; hostname: string };

export function readTurnstileConfiguration(
  env: Readonly<Record<string, string | undefined>> = process.env
): TurnstileConfiguration {
  const mode = env.TURNSTILE_MODE?.trim() || "off";
  const siteKey = env.TURNSTILE_SITE_KEY?.trim() ?? "";
  const secretKey = env.TURNSTILE_SECRET_KEY?.trim() ?? "";
  const hostname = env.TURNSTILE_HOSTNAME?.trim().toLowerCase() ?? "";
  if (mode === "off") return { mode };
  if (
    mode !== "required" ||
    !/^[\w-]{20,128}$/.test(siteKey) ||
    !/^[\w-]{20,128}$/.test(secretKey) ||
    !/^(?=.{1,253}$)[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(hostname) ||
    (env.NODE_ENV === "production" &&
      (siteKey.includes("000000000000000") || secretKey.includes("000000000000000")))
  ) {
    return { mode: "invalid" };
  }
  return { mode, siteKey, secretKey, hostname };
}

export function publicTurnstileConfiguration() {
  const config = readTurnstileConfiguration();
  return config.mode === "required" ? config.siteKey : null;
}

export async function verifyDiagnosticChallenge(
  action: DiagnosticAction,
  token: FormDataEntryValue | null,
  config = readTurnstileConfiguration(),
  request = fetch
): Promise<"accepted" | "rejected" | "unavailable"> {
  if (config.mode === "off") return "accepted";
  if (config.mode !== "required") return "unavailable";
  if (typeof token !== "string" || !token || token.length > 2048) return "rejected";

  try {
    const response = await request(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        body: new URLSearchParams({ secret: config.secretKey, response: token }),
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(4000)
      }
    );
    if (!response.ok) return "unavailable";
    const result = await response.json();
    return result?.success === true &&
      result.hostname === config.hostname &&
      result.action === action
      ? "accepted"
      : "rejected";
  } catch {
    return "unavailable";
  }
}
