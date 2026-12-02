import { Prisma } from "@/app/generated/prisma/client";
import { database } from "@/lib/database";
import type { CatalogAvailability } from "./catalog-availability";
import { getSpanishSearchVariants } from "./spanish-search";

export type CatalogSort = "relevance" | "name" | "recent" | "price-asc" | "price-desc";

type CatalogSearch = {
  availability: CatalogAvailability | "";
  brand: string;
  category: string;
  subcategory: string;
  query: string;
  searchSpecifications: boolean;
  sort: CatalogSort;
};

const availabilitySql = {
  ready: Prisma.sql`p."stockTotal" > 0`,
  special: Prisma.sql`p."specialOrder" AND COALESCE(p."stockTotal", 0) <= 0`,
  soldout: Prisma.sql`NOT p."specialOrder" AND p."stockTotal" <= 0`,
  unknown: Prisma.sql`NOT p."specialOrder" AND p."stockTotal" IS NULL`
};

const sortSql = {
  relevance: Prisma.sql``,
  name: Prisma.sql``,
  recent: Prisma.sql`p."updatedAt" DESC, `,
  "price-asc": Prisma.sql`p."basePriceWithTax" ASC NULLS LAST, `,
  "price-desc": Prisma.sql`p."basePriceWithTax" DESC NULLS LAST, `
};

function literalPattern(value: string) {
  const folded = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return "%" + folded.replace(/[\\%_]/g, "\\$&") + "%";
}

function foldedText(field: Prisma.Sql) {
  return Prisma.sql`LOWER(TRANSLATE(${field}, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'))`;
}

export function catalogSearchQuery(filters: CatalogSearch) {
  const predicates = [Prisma.sql`p."status" = 'PUBLISHED'`];
  if (filters.category) predicates.push(Prisma.sql`p."category" = ${filters.category}`);
  if (filters.brand) predicates.push(Prisma.sql`p."brand" = ${filters.brand}`);
  if (filters.subcategory) {
    predicates.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "SicoddCatalogSubcategory" s
      WHERE s."id" = p."supplierSubcategoryId" AND s."code" = ${filters.subcategory}
    )`);
  }
  if (filters.availability) predicates.push(availabilitySql[filters.availability]);

  const tokens = [...new Set(filters.query.split(/\s+/).filter(Boolean).slice(0, 8))];
  const fields = [
    Prisma.sql`p."name"`,
    Prisma.sql`p."brand"`,
    Prisma.sql`p."category"`,
    Prisma.sql`p."description"`,
    ...(filters.searchSpecifications ? [Prisma.sql`p."specifications"::text`] : []),
    Prisma.sql`p."sku"`,
    Prisma.sql`p."upc"`,
    Prisma.sql`p."partNumber"`
  ];

  const patterns = tokens.map((token) => [
    ...new Set([token, ...getSpanishSearchVariants(token)].map(literalPattern))
  ]);
  const exactSku = Prisma.sql`(LOWER(p."sku") = LOWER(${filters.query}) OR LOWER(p."upc") = LOWER(${filters.query}))`;
  const exactPart = Prisma.sql`LOWER(p."partNumber") = LOWER(${filters.query})`;
  if (patterns.length) {
    // Tokens have no whitespace, so a field separator cannot introduce a match.
    const combined = foldedText(Prisma.sql`CONCAT_WS(' ', ${Prisma.join(fields)})`);
    const allTerms = Prisma.join(
      patterns.map((set) => Prisma.sql`${combined} LIKE ANY (${set}::text[])`),
      " AND "
    );
    predicates.push(Prisma.sql`(${exactSku} OR ${exactPart} OR (${allTerms}))`);
  }
  const tiers =
    filters.sort === "relevance"
      ? patterns.map((set) =>
          fields.map(
            (field) => Prisma.sql`${foldedText(field)} LIKE ANY (${set}::text[])`
          )
        )
      : [];
  const scores = tiers.map(
    (tier) =>
      Prisma.sql`(CASE ${Prisma.join(
        tier.map((match, index) => Prisma.sql`WHEN ${match} THEN ${index + 1}::int`),
        " "
      )} ELSE 9 END)`
  );

  const order =
    filters.sort === "relevance" && scores.length
      ? Prisma.sql`(CASE WHEN ${exactSku} THEN 0 WHEN ${exactPart} THEN 1 ELSE 2 END),
          (${Prisma.join(scores, " + ")}), `
      : sortSql[filters.sort];
  const scope = Prisma.sql`FROM "Product" p WHERE ${Prisma.join(predicates, " AND ")}`;
  return {
    count: Prisma.sql`SELECT COUNT(*)::int AS count ${scope}`,
    page: (limit: number, offset: number) => Prisma.sql`SELECT p."id" ${scope}
      ORDER BY ${order} p."name" ASC, p."id" ASC LIMIT ${limit} OFFSET ${offset}`
  };
}

export async function countCatalogProducts(query: ReturnType<typeof catalogSearchQuery>) {
  const [result] = await database.$queryRaw<{ count: number }[]>(query.count);
  return result?.count ?? 0;
}
