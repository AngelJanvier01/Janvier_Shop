import Link from "next/link";
import { LabPage } from "../lab-page";
import { createPageMetadata } from "@/lib/seo";
import styles from "../laboratory.module.css";

export const metadata = createPageMetadata({
  title: "Herramientas técnicas",
  path: "/laboratorio/herramientas",
  description:
    "Herramientas JANVIER para planear capacidad, almacenamiento e infraestructura."
});

export default function ToolsPage() {
  return (
    <LabPage
      title="Herramientas técnicas."
      description="Calcula capacidad y compara configuraciones antes de elegir el equipo."
    >
      <div className={styles.collection}>
        <Link className={styles.card} href="/laboratorio/herramientas/raid">
          <h2>Calculadora RAID</h2>
          <p>Compara cuánto almacenamiento queda disponible con espejos o paridad.</p>
        </Link>
      </div>
    </LabPage>
  );
}
