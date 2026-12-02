import type { MetadataRoute } from "next";

import { database } from "@/lib/database";
import { experimentPath, experiments } from "@/lib/laboratory/experiments";
import { absoluteUrl, searchIndexingIsEnabled } from "@/lib/seo";

export const dynamic = "force-dynamic";

const publicRoutes: Array<{
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  path: string;
  priority: number;
}> = [
  { changeFrequency: "weekly", path: "/", priority: 1 },
  { changeFrequency: "monthly", path: "/estudio", priority: 0.9 },
  { changeFrequency: "monthly", path: "/soluciones", priority: 0.9 },
  { changeFrequency: "weekly", path: "/proyectos", priority: 0.8 },
  { changeFrequency: "monthly", path: "/suministro", priority: 0.9 },
  { changeFrequency: "daily", path: "/suministro/catalogo", priority: 0.9 },
  { changeFrequency: "monthly", path: "/laboratorio", priority: 0.7 },
  { changeFrequency: "monthly", path: "/laboratorio/herramientas", priority: 0.7 },
  { changeFrequency: "monthly", path: "/laboratorio/herramientas/raid", priority: 0.7 },
  { changeFrequency: "monthly", path: "/laboratorio/experimentos", priority: 0.6 },
  ...experiments.map(({ slug }) => ({
    changeFrequency: "monthly" as const,
    path: experimentPath(slug),
    priority: 0.5
  })),
  { changeFrequency: "yearly", path: "/acerca", priority: 0.7 },
  { changeFrequency: "yearly", path: "/contacto", priority: 0.8 },
  { changeFrequency: "monthly", path: "/diagnostico", priority: 0.9 },
  { changeFrequency: "monthly", path: "/aplicacion", priority: 0.6 },
  { changeFrequency: "yearly", path: "/privacidad", priority: 0.3 },
  { changeFrequency: "yearly", path: "/terminos", priority: 0.3 }
];

async function sitemapEntries(): Promise<MetadataRoute.Sitemap> {
  if (!searchIndexingIsEnabled()) return [];

  const staticEntries: MetadataRoute.Sitemap = publicRoutes.map((route) => ({
    changeFrequency: route.changeFrequency,
    priority: route.priority,
    url: absoluteUrl(route.path)
  }));

  const [projects, products] = await Promise.all([
    database.project.findMany({
      orderBy: { updatedAt: "desc" },
      select: { slug: true, updatedAt: true },
      where: { isPublic: true }
    }),
    database.product.findMany({
      orderBy: { updatedAt: "desc" },
      select: { slug: true, updatedAt: true },
      where: { status: "PUBLISHED" }
    })
  ]);

  return [
    ...staticEntries,
    ...projects.map((project) => ({
      changeFrequency: "monthly" as const,
      lastModified: project.updatedAt,
      priority: 0.7,
      url: absoluteUrl(`/proyectos/${project.slug}`)
    })),
    ...products.map((product) => ({
      changeFrequency: "weekly" as const,
      lastModified: product.updatedAt,
      priority: 0.6,
      url: absoluteUrl(`/suministro/catalogo/${product.slug}`)
    }))
  ];
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;"
    };
    return entities[character]!;
  });
}

export async function GET() {
  try {
    const entries = await sitemapEntries();
    const urls = entries.map((entry) => {
      const lastModified =
        entry.lastModified && new Date(entry.lastModified).toISOString();
      return [
        "<url>",
        "<loc>" + escapeXml(entry.url) + "</loc>",
        lastModified ? "<lastmod>" + lastModified + "</lastmod>" : "",
        entry.changeFrequency
          ? "<changefreq>" + entry.changeFrequency + "</changefreq>"
          : "",
        entry.priority !== undefined ? "<priority>" + entry.priority + "</priority>" : "",
        "</url>"
      ].join("");
    });
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.join("\n") +
        "\n</urlset>\n",
      {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      }
    );
  } catch {
    console.error("JANVIER sitemap unavailable");
    return new Response("Sitemap temporalmente no disponible.\n", {
      headers: { "Cache-Control": "no-store", "Retry-After": "300" },
      status: 503
    });
  }
}
