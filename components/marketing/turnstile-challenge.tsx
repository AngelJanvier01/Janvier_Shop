"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import type { DiagnosticAction } from "@/lib/diagnostics/turnstile";

type Widget = {
  render: (
    target: HTMLElement,
    options: Record<string, string | boolean | ((token: string) => void)>
  ) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};

export function TurnstileChallenge({
  action,
  siteKey,
  submission
}: {
  action: DiagnosticAction;
  siteKey: string;
  submission: object;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const [script, setScript] = useState<"loading" | "ready" | "error">("loading");
  const [verification, setVerification] = useState({ token: "", error: false });

  useEffect(() => {
    const api = (window as Window & { turnstile?: Widget }).turnstile;
    if (script !== "ready" || !api || !container.current) return;
    const id = api.render(container.current, {
      sitekey: siteKey,
      action,
      size: "flexible",
      "response-field": false,
      callback: (token) => setVerification({ token, error: false }),
      "expired-callback": () => setVerification({ token: "", error: false }),
      "error-callback": () => setVerification({ token: "", error: true })
    });
    widgetId.current = id;
    return () => {
      api.remove(id);
      widgetId.current = null;
    };
  }, [script, siteKey, action]);

  useEffect(() => {
    const api = (window as Window & { turnstile?: Widget }).turnstile;
    if (widgetId.current) api?.reset(widgetId.current);
  }, [submission]);

  return (
    <>
      <Script
        id="janvier-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setScript("ready")}
        onError={() => setScript("error")}
      />
      <div ref={container} />
      <input type="hidden" name="turnstileToken" value={verification.token} />
      {script === "error" || verification.error ? (
        <p role="status">
          La verificación no está disponible. Puedes escribirnos por WhatsApp.
        </p>
      ) : null}
    </>
  );
}
