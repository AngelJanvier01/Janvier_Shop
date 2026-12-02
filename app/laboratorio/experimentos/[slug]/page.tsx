import { notFound } from "next/navigation";
import { experimentPath, experiments } from "@/lib/laboratory/experiments";
import { createPageMetadata } from "@/lib/seo";
import { LabPage } from "../../lab-page";
import { OrbitDemo } from "./orbit-demo";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return experiments.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const experiment = experiments.find((entry) => entry.slug === slug);
  if (!experiment) notFound();
  return createPageMetadata({
    title: experiment.title,
    path: experimentPath(slug),
    description: experiment.description
  });
}

export default async function ExperimentPage({ params }: Props) {
  const { slug } = await params;
  const experiment = experiments.find((entry) => entry.slug === slug);
  if (!experiment) notFound();

  return (
    <LabPage title={experiment.title} description={experiment.description}>
      {slug === "orbitas-ascii" ? (
        <OrbitDemo preview={experiment.preview} />
      ) : (
        <pre aria-hidden="true">{experiment.preview}</pre>
      )}
      <p>Autoría y licencia. {experiment.license}</p>
    </LabPage>
  );
}
