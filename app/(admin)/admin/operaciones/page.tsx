import { requireSettingsAdmin } from "@/lib/auth/current-admin";
import { database } from "@/lib/database";
import { reviewIncident } from "./actions";
import styles from "./page.module.css";

export const metadata = { title: "Operaciones" };

export default async function OperationsPage({
  searchParams
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  await requireSettingsAdmin();
  const requested = (await searchParams).estado;
  const state =
    requested === "activos" || requested === "recuperados" ? requested : "todos";
  const incidents = await database.forensicIncident.findMany({
    where:
      state === "activos"
        ? { recoveredAt: null }
        : state === "recuperados"
          ? { recoveredAt: { not: null } }
          : {},
    orderBy: { openedAt: "desc" },
    take: 100,
    include: {
      events: { orderBy: { observedAt: "asc" }, take: 100 },
      deliveries: { orderBy: { createdAt: "asc" } }
    }
  });
  const pressure = await database.forensicPressure.findMany({
    take: 20,
    orderBy: { service: "asc" }
  });
  return (
    <section className={styles.page}>
      <p className={styles.kicker}>CONTROL_ROOM / OPERACIONES</p>
      <h1>Incidentes operativos</h1>
      <p>
        Presión observada:{" "}
        {pressure.map((item) => `${item.service}: ${item.level}`).join(" · ") ||
          "Sin datos"}
      </p>
      <p>
        Últimos 100 incidentes observados. Los intervalos sin cobertura no representan
        disponibilidad.
      </p>
      <form className={styles.filter} method="get">
        <label htmlFor="incident-state">Estado</label>
        <select id="incident-state" name="estado" defaultValue={state}>
          <option value="todos">Todos</option>
          <option value="activos">Activos</option>
          <option value="recuperados">Recuperados</option>
        </select>
        <button type="submit">Filtrar</button>
      </form>
      {incidents.length === 0 && <p>No hay incidentes registrados por este sistema.</p>}
      <div className={styles.incidentList}>
        {incidents.map((incident) => (
          <details className={styles.incident} key={incident.id}>
            <summary>
              {incident.service} · {incident.recoveredAt ? "Recuperado" : "Activo"} ·{" "}
              {incident.openedAt.toISOString()}
            </summary>
            <p>
              {incident.severity} · {incident.diagnosis} · {incident.certainty}
            </p>
            <p>Recuperación: {incident.recoveredAt?.toISOString() ?? "No observada"}</p>
            <p>Diagnóstico: {incident.diagnosedAt?.toISOString() ?? "Pendiente"}</p>
            <ul>
              {incident.events.map((event) => {
                const data =
                  event.payload &&
                  typeof event.payload === "object" &&
                  !Array.isArray(event.payload)
                    ? (event.payload as Record<string, unknown>)
                    : null;
                const memory =
                  typeof data?.memoryCurrent === "number"
                    ? ` · RAM ${(data.memoryCurrent / 1048576).toFixed(0)} MiB`
                    : "";
                const limit =
                  typeof data?.memoryLimit === "number"
                    ? ` / ${(data.memoryLimit / 1048576).toFixed(0)} MiB`
                    : "";
                return (
                  <li key={event.id}>
                    {event.observedAt.toISOString()} · {event.kind} · {event.source}
                    {memory}
                    {limit}
                  </li>
                );
              })}
            </ul>
            <p>
              Notificaciones:{" "}
              {incident.deliveries
                .map((delivery) => `${delivery.kind}: ${delivery.state}`)
                .join(" · ") || "Sin datos"}
            </p>
            <a href={`/api/admin/operaciones/${incident.id}/informe`}>
              Descargar informe
            </a>
            <form className={styles.review} action={reviewIncident}>
              <input type="hidden" name="id" value={incident.id} />
              <label>
                Nota administrativa
                <textarea
                  name="note"
                  maxLength={1000}
                  defaultValue={incident.reviewNote ?? ""}
                />
              </label>
              <p>No incluyas datos personales, credenciales ni información financiera.</p>
              <button type="submit">Marcar revisado y guardar nota</button>
            </form>
          </details>
        ))}
      </div>
    </section>
  );
}
