import Link from "next/link";
import { createPageMetadata } from "@/lib/seo";
import { experimentPath, experiments } from "@/lib/laboratory/experiments";
import { LabPage } from "../lab-page";
import styles from "../laboratory.module.css";

export const metadata = createPageMetadata({
  title: "Experimentos visuales",
  path: "/laboratorio/experimentos",
  description: "Demostraciones originales de programación creativa de JANVIER."
});

export default function ExperimentsPage() {
  return (
    <LabPage
      title="Experimentos visuales."
      description="Piezas originales hechas con código. Cada experimento tiene su propia página para abrirlo y compartirlo."
    >
      <div className={styles.collection}>
        {experiments.map((experiment) => (
          <Link
            className={styles.card}
            href={experimentPath(experiment.slug)}
            key={experiment.slug}
          >
            <pre className={styles.terminal} aria-hidden="true">
              {experiment.preview}
            </pre>
            <h2>{experiment.title}</h2>
            <p>{experiment.description}</p>
            <p>{experiment.license}</p>
          </Link>
        ))}
      </div>
    </LabPage>
  );
}
