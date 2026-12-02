import Link from "next/link";
import { DiagnosticRequestBoard } from "@/components/admin/diagnostic-request-board";
import { requireCurrentAdmin, requireSettingsAdmin } from "@/lib/auth/current-admin";
import { database } from "@/lib/database";

import styles from "./page.module.css";

export const metadata = {
  robots: { index: false, follow: false },
  title: "Diagnósticos"
};

export default async function AdminDiagnosticsPage({
  searchParams
}: {
  searchParams: Promise<{ folder?: string }>;
}) {
  const spam = (await searchParams).folder === "spam";
  const admin = spam ? (await requireSettingsAdmin()).admin : await requireCurrentAdmin();
  const canQuarantine = admin.role === "ADMIN" || admin.role === "OWNER";
  const requests = await database.diagnosticRequest.findMany({
    where: { status: spam ? "SPAM" : { not: "SPAM" } },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: 100
  });

  return (
    <section className={styles.page}>
      <p>INTAKE / DIAGNOSTIC_PIPELINE</p>
      <h1>{spam ? "Solicitudes en SPAM" : "Diagnósticos"}</h1>
      <p className={styles.lede}>
        Cada solicitud llega con su contexto. Clasifícala, deja notas privadas y crea una
        propuesta sólo cuando tenga sentido.
      </p>
      {canQuarantine ? (
        <Link href={spam ? "/admin/diagnosticos" : "/admin/diagnosticos?folder=spam"}>
          {spam ? "Volver a solicitudes" : "Revisar carpeta SPAM"}
        </Link>
      ) : null}
      <DiagnosticRequestBoard
        canQuarantine={canQuarantine}
        spam={spam}
        requests={requests.map((request) => ({
          companyName: request.companyName,
          contactName: request.contactName,
          createdAt: request.createdAt.toISOString(),
          email: request.email,
          id: request.id,
          message: request.message,
          phone: request.phone,
          privateNotes: request.privateNotes,
          proposalId: request.proposalId,
          service: request.service,
          spamReason: request.spamReason,
          status: request.status,
          timeline: request.timeline
        }))}
      />
    </section>
  );
}
