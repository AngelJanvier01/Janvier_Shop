import type { Metadata } from "next";

import { InformationPage } from "@/components/marketing/information-page";
import { PortfolioProjectList } from "@/components/marketing/portfolio-project-list";
import { database } from "@/lib/database";
import { createPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPageMetadata({
  description:
    "Cómo trabaja JANVIER en proyectos de software e infraestructura y qué documenta al publicar un caso autorizado.",
  path: "/proyectos",
  title: "Proyectos"
});

export default async function ProjectsPage() {
  const projects = await database.project.findMany({
    where: { isPublic: true },
    orderBy: { updatedAt: "desc" },
    select: { slug: true, summary: true, title: true }
  });

  return (
    <InformationPage
      closing="¿Tienes un proyecto parecido? Hablemos."
      label="PROYECTOS / TRABAJO_SELECCIONADO"
      lede={
        projects.length
          ? "Consulta los casos que podemos compartir. Cada uno describe la necesidad, nuestro trabajo y el resultado."
          : "Aún no hay casos publicados. Así definimos el alcance, documentamos las decisiones y revisamos los resultados de cada proyecto."
      }
      titleSize="medium"
      visualModule={{
        label: "CASOS / TRABAJO_AUTORIZADO",
        title: "NECESIDAD / TRABAJO / RESULTADO",
        stages: ["Problema", "Implementación", "Resultado"],
        signals: [
          {
            label: "EN ESTA PÁGINA",
            value: projects.length ? "Casos autorizados" : "Metodología"
          },
          { label: "PRIVACIDAD", value: "Por cliente" }
        ]
      }}
      sections={[
        {
          title: "Lo importante del proyecto",
          copy: "Cada caso explica el problema, las decisiones técnicas y el resultado para que se entienda el trabajo realizado."
        },
        {
          title: "Reserva por proyecto",
          copy: "Antes de publicar un caso acordamos con el cliente qué información se puede compartir y si aparecerá su nombre."
        },
        {
          title: "Información suficiente",
          copy: "Al terminar el trabajo, revisamos con el cliente los resultados que se pueden comprobar y dejamos documentados los pendientes."
        }
      ]}
      title={projects.length ? "Proyectos y resultados." : "Cómo trabajamos."}
    >
      <PortfolioProjectList projects={projects} />
    </InformationPage>
  );
}
