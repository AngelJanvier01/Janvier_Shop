import { LabPage } from "../../lab-page";
import { createPageMetadata } from "@/lib/seo";
import { RaidCalculator } from "./calculator";

export const metadata = createPageMetadata({
  title: "Calculadora RAID",
  path: "/laboratorio/herramientas/raid",
  description:
    "Calcula capacidad bruta, útil y de redundancia en TB y TiB para RAID 0, 1, 5, 6 y 10."
});

export default function RaidPage() {
  return (
    <LabPage
      title="Calculadora RAID."
      description="Dimensiona un arreglo de discos y consulta qué fallos puede tolerar cada nivel."
    >
      <RaidCalculator />
    </LabPage>
  );
}
