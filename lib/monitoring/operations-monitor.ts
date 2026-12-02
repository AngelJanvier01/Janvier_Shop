import { EmailNotificationKind } from "@/app/generated/prisma/client";
import { database } from "@/lib/database";
import { getEmailConfiguration } from "@/lib/notifications/config";
import { queueAdminEmail } from "@/lib/notifications/outbox";

import { probeHttpHealth } from "./health-probe";
import type { HttpObservation } from "./http-spool";

type Incident = {
  actionUrl?: string;
  details: Array<{ label: string; value: string }>;
  key: MonitorKey;
  summary: string;
  title: string;
};

const monitorKeys = [
  "web-internal",
  "web-public",
  "sicodd-stalled",
  "sicodd-overdue",
  "image-pipeline",
  "email-outbox"
] as const;

type MonitorKey = (typeof monitorKeys)[number];

const minute = 60_000;
const hour = 60 * minute;

function configuredUrl(name: string) {
  const value = process.env[name]?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

async function webIncident(
  key: Extract<MonitorKey, "web-internal" | "web-public">,
  label: string,
  url: string | null,
  actionUrl?: string
): Promise<{
  incident: Incident | null;
  healthy: boolean | null;
  status: number | null;
}> {
  if (!url) return { incident: null, healthy: null, status: null };
  const result = await probeHttpHealth(url);
  if (result.healthy) return { incident: null, healthy: true, status: result.status };
  return {
    healthy: false,
    status: result.status,
    incident: {
      actionUrl,
      details: [
        { label: "Comprobación", value: label },
        {
          label: "HTTP",
          value: result.status === null ? "Sin respuesta" : String(result.status)
        },
        { label: "Detalle", value: result.detail },
        { label: "Causa", value: "Desconocida" }
      ],
      key,
      summary:
        "El monitor no pudo confirmar que la aplicación y su conexión a PostgreSQL estén disponibles.",
      title: `Sitio ${label.toLowerCase()} no disponible`
    } satisfies Incident
  };
}

async function databaseIncidents(now: Date, appUrl: string) {
  const stalledCutoff = new Date(now.getTime() - 30 * minute);
  const overdueCutoff = new Date(now.getTime() - 30 * hour);
  const imageBacklogCutoff = new Date(now.getTime() - 2 * hour);
  const imageLockCutoff = new Date(now.getTime() - 30 * minute);
  const emailBacklogCutoff = new Date(now.getTime() - 15 * minute);
  const [
    stalledRun,
    settings,
    latestCompletedFullRun,
    oldImageJobs,
    stuckImageJobs,
    deadImages,
    oldEmails,
    deadEmails
  ] = await Promise.all([
    database.sicoddSyncRun.findFirst({
      orderBy: { startedAt: "asc" },
      select: { id: true, sequence: true, startedAt: true },
      where: { startedAt: { lt: stalledCutoff }, status: "RUNNING" }
    }),
    database.sicoddSyncSettings.findUnique({
      select: { lastScheduledRunAt: true, scheduleEnabled: true },
      where: { id: "sicodd-primary" }
    }),
    database.sicoddSyncRun.findFirst({
      orderBy: { finishedAt: "desc" },
      select: { finishedAt: true },
      where: { finishedAt: { not: null }, status: "COMPLETED", type: "DAILY_SYNC" }
    }),
    database.productImageDerivative.count({
      where: {
        createdAt: { lt: imageBacklogCutoff },
        status: { in: ["PENDING", "RETRY"] }
      }
    }),
    database.productImageDerivative.count({
      where: { lockedAt: { lt: imageLockCutoff }, status: "PROCESSING" }
    }),
    database.productImageDerivative.count({ where: { status: "DEAD" } }),
    database.emailOutbox.count({
      where: {
        createdAt: { lt: emailBacklogCutoff },
        status: { in: ["PENDING", "RETRY", "PROCESSING"] }
      }
    }),
    database.emailOutbox.count({ where: { status: "DEAD" } })
  ]);

  const incidents = new Map<MonitorKey, Incident>();
  const latestFullSyncAt =
    latestCompletedFullRun?.finishedAt &&
    (!settings?.lastScheduledRunAt ||
      latestCompletedFullRun.finishedAt > settings.lastScheduledRunAt)
      ? latestCompletedFullRun.finishedAt
      : settings?.lastScheduledRunAt;
  if (stalledRun) {
    incidents.set("sicodd-stalled", {
      actionUrl: `${appUrl}/admin/sincronizacion`,
      details: [
        {
          label: "Corrida",
          value: stalledRun.sequence ? `#${stalledRun.sequence}` : stalledRun.id
        },
        { label: "Inicio", value: stalledRun.startedAt.toISOString() },
        { label: "Umbral", value: "30 minutos" }
      ],
      key: "sicodd-stalled",
      summary:
        "Una sincronización permanece en ejecución más tiempo del esperado y puede haber perdido su worker.",
      title: "Sincronización SICODD detenida"
    });
  }
  if (
    settings?.scheduleEnabled &&
    (!latestFullSyncAt || latestFullSyncAt < overdueCutoff)
  ) {
    incidents.set("sicodd-overdue", {
      actionUrl: `${appUrl}/admin/sincronizacion`,
      details: [
        {
          label: "Última ejecución programada",
          value: latestFullSyncAt?.toISOString() ?? "Nunca completada"
        },
        { label: "Umbral", value: "30 horas" }
      ],
      key: "sicodd-overdue",
      summary:
        "El catálogo no registra una sincronización programada completa dentro de la ventana esperada.",
      title: "Sincronización automática atrasada"
    });
  }
  if (oldImageJobs || stuckImageJobs || deadImages) {
    incidents.set("image-pipeline", {
      actionUrl: `${appUrl}/admin/catalogo?images=processing`,
      details: [
        { label: "Pendientes por más de 2 h", value: String(oldImageJobs) },
        { label: "Procesando por más de 30 min", value: String(stuckImageJobs) },
        { label: "Agotaron sus intentos", value: String(deadImages) }
      ],
      key: "image-pipeline",
      summary:
        "El procesamiento de imágenes contiene trabajos atrasados, bloqueados o agotados.",
      title: "Incidencia en pipeline de imágenes"
    });
  }
  if (oldEmails || deadEmails) {
    incidents.set("email-outbox", {
      actionUrl: `${appUrl}/admin/ajustes/correo`,
      details: [
        { label: "Correos pendientes por más de 15 min", value: String(oldEmails) },
        { label: "Correos sin más reintentos", value: String(deadEmails) }
      ],
      key: "email-outbox",
      summary:
        "La cola transaccional contiene entregas atrasadas o que agotaron sus reintentos.",
      title: "Incidencia en entrega de correo"
    });
  }
  return incidents;
}

function eventPrefix(key: MonitorKey) {
  return `operations-monitor:${key}:`;
}

async function synchronizeIncident(
  key: MonitorKey,
  incident: Incident | null,
  now: Date
) {
  const prefix = eventPrefix(key);
  const latest = await database.emailOutbox.findFirst({
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, dedupeKey: true, id: true },
    where: { dedupeKey: { startsWith: prefix } }
  });
  const active = latest?.dedupeKey.includes(":alert:") ?? false;
  if (incident && !active) {
    return queueAdminEmail({
      actionLabel: incident.actionUrl ? "Abrir panel privado" : undefined,
      actionUrl: incident.actionUrl,
      dedupeKey: `${prefix}alert:${now.toISOString()}`,
      details: incident.details,
      kind: EmailNotificationKind.ADMIN_OPERATIONS_ALERT,
      priority: 100,
      subject: `JANVIER · ALERTA · ${incident.title}`,
      summary: incident.summary,
      title: incident.title,
      tone: "alert"
    });
  }
  if (!incident && active && latest) {
    return queueAdminEmail({
      actionLabel: "Abrir panel privado",
      actionUrl: getEmailConfiguration().appUrl + "/admin",
      dedupeKey: `${prefix}recovered:${latest.id}`,
      details: [
        { label: "Incidencia", value: key },
        { label: "Detectada", value: latest.createdAt.toISOString() },
        { label: "Recuperada", value: now.toISOString() }
      ],
      kind: EmailNotificationKind.ADMIN_OPERATIONS_ALERT,
      priority: 80,
      subject: `JANVIER · RECUPERADO · ${key}`,
      summary:
        "El monitor volvió a comprobar el servicio y la incidencia ya no está activa.",
      title: "Servicio recuperado",
      tone: "signal"
    });
  }
  return { queued: 0 };
}

export async function synchronizeOperationsMonitor(
  now = new Date(),
  options: { observation?: HttpObservation } = {}
) {
  const configuration = getEmailConfiguration();
  const internalUrl = configuredUrl("MONITOR_INTERNAL_HEALTH_URL");
  const publicUrl = configuredUrl("MONITOR_PUBLIC_HEALTH_URL");
  const [internal, publicResult, databaseResults] = await Promise.all([
    options.observation ? Promise.resolve({ incident: null, healthy: options.observation.localHealthy, status: options.observation.localStatus }) : webIncident("web-internal", "interno", internalUrl, configuration.appUrl),
    options.observation ? Promise.resolve({ incident: null, healthy: options.observation.publicHealthy, status: options.observation.publicStatus }) : webIncident("web-public", "público", publicUrl, configuration.appUrl),
    databaseIncidents(now, configuration.appUrl)
  ]);
  if (internal.incident) databaseResults.set(internal.incident.key, internal.incident);
  if (publicResult.incident)
    databaseResults.set(publicResult.incident.key, publicResult.incident);

  let queued = 0;
  for (const key of monitorKeys) {
    if (
      process.env.JANVIER_FORENSICS_ENABLED === "true" &&
      (key === "web-internal" || key === "web-public")
    )
      continue;
    if ((key === "web-internal" && !internalUrl) || (key === "web-public" && !publicUrl))
      continue;
    const result = await synchronizeIncident(key, databaseResults.get(key) ?? null, now);
    queued += result.queued;
  }
  return { active: databaseResults.size, queued };
}

/** Probe independently from every database query. */
export async function observeWebHealth(now = new Date()): Promise<HttpObservation> {
  const [local, external] = await Promise.all([
    webIncident("web-internal", "interno", configuredUrl("MONITOR_INTERNAL_HEALTH_URL")),
    webIncident("web-public", "público", configuredUrl("MONITOR_PUBLIC_HEALTH_URL"))
  ]);
  return { observedAt: now.toISOString(), localHealthy: local.healthy,
    publicHealthy: external.healthy, localStatus: local.status, publicStatus: external.status };
}
