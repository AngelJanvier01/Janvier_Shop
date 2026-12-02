export type ExperimentTechnique =
  "ASCII" | "CANVAS_2D" | "WEBGL" | "PARTICLES" | "GENERATIVE" | "PROCEDURAL";

export type Experiment = {
  slug: string;
  title: string;
  description: string;
  author: string;
  license: string;
  techniques: readonly ExperimentTechnique[];
  preview: string;
};

export function orbitFrame(phase: number) {
  const width = 41;
  const height = 15;
  const rows = Array.from({ length: height }, () => Array<string>(width).fill(" "));
  rows[7]![20] = "+";
  for (let orbit = 1; orbit <= 3; orbit += 1) {
    for (let dot = 0; dot < 24; dot += 1) {
      const angle = (dot * Math.PI) / 12 + (phase * orbit) / 12;
      const x = Math.round(20 + Math.cos(angle) * (orbit * 5 + 3));
      const y = Math.round(7 + Math.sin(angle) * orbit * 2);
      rows[y]![x] = dot === 0 ? "*" : orbit === 3 ? ":" : ".";
    }
  }
  return rows.map((row) => row.join("")).join("\n");
}

export const experiments = [
  {
    slug: "orbitas-ascii",
    title: "Órbitas ASCII",
    description:
      "Una demostración original de geometría procedural. Tres órbitas se dibujan con puntos y asteriscos en una cuadrícula de texto.",
    author: "JANVIER",
    license: "© JANVIER. Todos los derechos reservados.",
    techniques: ["ASCII", "PROCEDURAL", "GENERATIVE"],
    preview: orbitFrame(0)
  }
] satisfies readonly Experiment[];

export function experimentPath(slug: string): `/laboratorio/experimentos/${string}` {
  return `/laboratorio/experimentos/${slug}`;
}
