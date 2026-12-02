"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";

import {
  createProposalFromDiagnosticRequest,
  setDiagnosticQuarantine,
  updateDiagnosticRequest
} from "@/app/(admin)/admin/diagnosticos/actions";

import styles from "./diagnostic-request-board.module.css";

type DiagnosticRequestItem = {
  companyName: string | null;
  contactName: string;
  createdAt: string;
  email: string;
  id: string;
  message: string;
  phone: string | null;
  privateNotes: string | null;
  proposalId: string | null;
  service: string;
  spamReason: string | null;
  status:
    "NEW" | "CONTACTED" | "QUALIFIED" | "PROPOSAL" | "WON" | "LOST" | "ARCHIVED" | "SPAM";
  timeline: string | null;
};

const statusLabels: Record<Exclude<DiagnosticRequestItem["status"], "SPAM">, string> = {
  ARCHIVED: "Archivado",
  CONTACTED: "Contactado",
  LOST: "No continuó",
  NEW: "Nuevo",
  PROPOSAL: "Propuesta",
  QUALIFIED: "Calificado",
  WON: "Ganado"
};

function RequestCard({
  request,
  canQuarantine
}: {
  request: DiagnosticRequestItem;
  canQuarantine: boolean;
}) {
  const updateAction = updateDiagnosticRequest.bind(null, request.id);
  const proposalAction = createProposalFromDiagnosticRequest.bind(null, request.id);
  const [updateState, updateFormAction, isUpdating] = useActionState(updateAction, {});
  const [proposalState, proposalFormAction, isCreatingProposal] = useActionState(
    proposalAction,
    {}
  );
  const inSpam = request.status === "SPAM";
  const [spamState, spamAction, isMoving] = useActionState(
    setDiagnosticQuarantine.bind(null, request.id, inSpam),
    {}
  );

  return (
    <article className={styles.card} data-testid={`diagnostic-request-${request.id}`}>
      <header>
        <div>
          <p>{request.status}</p>
          <h2>{request.companyName ?? request.contactName}</h2>
          <span>{request.contactName}</span>
        </div>
        <time dateTime={request.createdAt}>
          {new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(
            new Date(request.createdAt)
          )}
        </time>
      </header>
      <dl>
        <div>
          <dt>NECESIDAD</dt>
          <dd>{request.service}</dd>
        </div>
        <div>
          <dt>HORIZONTE</dt>
          <dd>{request.timeline ?? "Por definir"}</dd>
        </div>
        <div>
          <dt>CONTACTO</dt>
          <dd>
            <a href={`mailto:${request.email}`}>{request.email}</a>
            {request.phone ? <a href={`tel:${request.phone}`}>{request.phone}</a> : null}
          </dd>
        </div>
      </dl>
      <p className={styles.message}>{request.message}</p>
      <div className={styles.forms}>
        {inSpam ? (
          <p>
            {request.spamReason === "HONEYPOT"
              ? "Detección automática del formulario"
              : "Clasificación administrativa"}
          </p>
        ) : (
          <>
            <form action={updateFormAction}>
              <label>
                <span>ESTADO</span>
                <select defaultValue={request.status} name="status">
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>NOTAS INTERNAS</span>
                <textarea
                  defaultValue={request.privateNotes ?? ""}
                  name="privateNotes"
                  rows={3}
                />
              </label>
              <button disabled={isUpdating} type="submit">
                {isUpdating ? "Guardando…" : "Guardar seguimiento"}
              </button>
              {updateState.error ? (
                <p className={styles.error}>{updateState.error}</p>
              ) : null}
              {updateState.success ? (
                <p className={styles.success}>{updateState.success}</p>
              ) : null}
            </form>
            <form action={proposalFormAction}>
              {request.proposalId || proposalState.proposalId ? (
                <Link
                  href={`/admin/propuestas/${proposalState.proposalId ?? request.proposalId}`}
                >
                  Abrir borrador vinculado
                </Link>
              ) : (
                <button
                  disabled={
                    isCreatingProposal ||
                    request.status === "LOST" ||
                    request.status === "ARCHIVED"
                  }
                  type="submit"
                >
                  {isCreatingProposal ? "Creando borrador…" : "Crear propuesta"}
                </button>
              )}
              {proposalState.error ? (
                <p className={styles.error}>{proposalState.error}</p>
              ) : null}
              {proposalState.success ? (
                <p className={styles.success}>{proposalState.success}</p>
              ) : null}
            </form>
          </>
        )}
        {canQuarantine &&
        (inSpam || (request.status === "NEW" && !request.proposalId)) ? (
          <form action={spamAction}>
            <button type="submit" disabled={isMoving}>
              {inSpam ? "Restaurar solicitud" : "Mover a SPAM"}
            </button>
            {spamState.error ? (
              <p role="alert" className={styles.error}>
                {spamState.error}
              </p>
            ) : null}
          </form>
        ) : null}
      </div>
    </article>
  );
}

export function DiagnosticRequestBoard({
  requests,
  canQuarantine,
  spam
}: {
  requests: DiagnosticRequestItem[];
  canQuarantine: boolean;
  spam: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"ALL" | DiagnosticRequestItem["status"]>("ALL");
  const filteredRequests = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es-MX");
    return requests.filter((request) => {
      const matchesStatus = status === "ALL" || request.status === status;
      const searchTarget = [
        request.companyName,
        request.contactName,
        request.email,
        request.message,
        request.service
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("es-MX");
      return (
        matchesStatus && (!normalizedQuery || searchTarget.includes(normalizedQuery))
      );
    });
  }, [query, requests, status]);

  if (!requests.length) {
    return (
      <section className={styles.empty}>
        <h2>
          {spam ? "La carpeta SPAM está vacía." : "Aún no hay diagnósticos por revisar."}
        </h2>
      </section>
    );
  }

  return (
    <>
      <div className={styles.filters}>
        <label>
          <span>BUSCAR</span>
          <input
            aria-label="Buscar diagnósticos"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Empresa, persona, correo o necesidad"
            type="search"
            value={query}
          />
        </label>
        {!spam ? (
          <label>
            <span>ESTADO</span>
            <select
              aria-label="Filtrar por estado"
              onChange={(event) => setStatus(event.target.value as typeof status)}
              value={status}
            >
              <option value="ALL">Todos los estados</option>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p>{filteredRequests.length} RESULTADOS</p>
      </div>
      <div className={styles.list}>
        {filteredRequests.map((request) => (
          <RequestCard key={request.id} request={request} canQuarantine={canQuarantine} />
        ))}
        {!filteredRequests.length ? (
          <section className={styles.empty}>
            <h2>No hay coincidencias.</h2>
            <p>Prueba otro texto o vuelve a mostrar todos los estados.</p>
          </section>
        ) : null}
      </div>
    </>
  );
}
