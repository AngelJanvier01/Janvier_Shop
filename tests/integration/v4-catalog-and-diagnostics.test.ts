import { randomUUID } from "node:crypto";
import { expect, describe, it, vi } from "vitest";
import { database } from "@/lib/database";
import { catalogSearchQuery, countCatalogProducts } from "@/lib/commerce/catalog-search";
import { recordDiagnosticRequest } from "@/lib/diagnostics/intake";
import { type DiagnosticRequestInput } from "@/lib/diagnostics/request";
import { getSpanishSearchVariants } from "@/lib/commerce/spanish-search";

const fixtureDatabase =
  process.env.JANVIER_DB_FIXTURES === "1" &&
  /^postgres(?:ql)?:\/\/[^@]+@127\.0\.0\.1:\d+\/janvier_v4_test(?:\?|$)/.test(
    process.env.DATABASE_URL ?? ""
  );

describe.skipIf(!fixtureDatabase)("V4 on a disposable PostgreSQL", () => {
  it("deduplicates concurrent diagnostic intake across forms and enqueues no spam", async () => {
    vi.stubEnv("MAIL_ENABLED", "true");
    vi.stubEnv("ALERT_RECIPIENTS", "alerts@example.test");
    const email = "diagnostic-fixture-" + randomUUID() + "@example.test";
    const input: DiagnosticRequestInput = {
      email,
      contactName: "Solicitud ficticia",
      service: "Software y automatización",
      message: "Queremos validar el registro de una sola solicitud."
    };
    try {
      await recordDiagnosticRequest(input, "contact", null, true);
      await Promise.all([
        recordDiagnosticRequest(input, "contact", null, false),
        recordDiagnosticRequest(input, "diagnostic", null, false),
        recordDiagnosticRequest(input, "contact", null, false)
      ]);
      const records = await database.diagnosticRequest.findMany({ where: { email } });
      expect(records.map((row) => row.status).sort()).toEqual(["NEW", "SPAM"]);
      const spam = records.find((row) => row.status === "SPAM")!;
      expect(spam.spamReason).toBe("HONEYPOT");
      const keys = records.map(
        ({ id }) => "diagnostic-request:" + id + ":alerts@example.test"
      );
      const queued = await database.emailOutbox.findMany({
        where: { dedupeKey: { in: keys } }
      });
      expect(queued.map(({ dedupeKey }) => dedupeKey)).toEqual([
        "diagnostic-request:" +
          records.find((row) => row.status === "NEW")!.id +
          ":alerts@example.test"
      ]);
      await database.emailOutbox.deleteMany({ where: { dedupeKey: { in: keys } } });
    } finally {
      vi.unstubAllEnvs();
      await database.diagnosticRequest.deleteMany({ where: { email } });
    }
  });

  it("ranks exact identifiers above text, handles Spanish flexion and measures 4,000 fixture rows", async () => {
    const owner = await database.adminUser.findFirstOrThrow({ select: { id: true } });
    const unique = "catalog-" + randomUUID().slice(0, 8);
    await database.$executeRaw`
      INSERT INTO "Product" ("id", "createdById", "sku", "slug", "name", "category", "description", "status", "updatedAt", "stockTotal")
      SELECT ${unique} || i, ${owner.id}, ${unique} || i, ${unique} || i,
        CASE WHEN i <= 2000 THEN 'Cámara de prueba ' ELSE 'Monitor de prueba ' END || i,
        ${unique}, 'Descripción sintética', 'PUBLISHED', NOW(), 7
      FROM generate_series(1, 4000) i
    `;
    try {
      const base = {
        category: unique,
        brand: "",
        subcategory: "",
        query: "camaras",
        availability: "",
        searchSpecifications: false,
        sort: "relevance"
      } as const;
      const identifiers = "JET-TEST-" + unique;
      const fixture = {
        category: unique,
        createdById: owner.id,
        status: "PUBLISHED" as const
      };
      const [sku, part, specification] = await Promise.all([
        database.product.create({
          data: {
            ...fixture,
            sku: identifiers,
            slug: unique + "-sku",
            name: "Zeta cámara",
            description: "Coincidencia exacta",
            stockTotal: 5
          }
        }),
        database.product.create({
          data: {
            ...fixture,
            sku: unique + "-part",
            slug: unique + "-part",
            name: "Alfa cámara",
            description: identifiers,
            partNumber: identifiers,
            stockTotal: 0,
            specialOrder: true
          }
        }),
        database.product.create({
          data: {
            ...fixture,
            sku: unique + "-spec",
            slug: unique + "-spec",
            name: "Lente de prueba",
            description: "Detalle",
            specifications: { Formato: "PruebaTécnica99" },
            stockTotal: null
          }
        })
      ]);
      await database.product.create({
        data: {
          ...fixture,
          sku: unique + "-hidden",
          slug: unique + "-hidden",
          name: identifiers,
          status: "ARCHIVED",
          description: "Debe quedar fuera",
          stockTotal: 8
        }
      });
      const query = catalogSearchQuery({ ...base, query: identifiers });
      expect(await database.$queryRaw(query.page(25, 0))).toEqual([
        { id: sku.id },
        { id: part.id }
      ]);
      expect(
        await countCatalogProducts(
          catalogSearchQuery({ ...base, query: "PruebaTécnica99" })
        )
      ).toBe(0);
      const technical = catalogSearchQuery({
        ...base,
        query: "PruebaTécnica99",
        searchSpecifications: true,
        availability: "unknown"
      });
      expect(await database.$queryRaw(technical.page(25, 0))).toEqual([
        { id: specification.id }
      ]);
      expect(
        await countCatalogProducts(
          catalogSearchQuery({ ...base, query: "%", availability: "ready" })
        )
      ).toBe(0);
      expect(
        await countCatalogProducts(
          catalogSearchQuery({ ...base, query: "", availability: "special" })
        )
      ).toBe(1);

      expect(await countCatalogProducts(catalogSearchQuery(base))).toBe(2002);
      const likeForLike = "cámaras";
      const previousWhere = {
        status: "PUBLISHED" as const,
        category: unique,
        OR: getSpanishSearchVariants(likeForLike).flatMap((term) =>
          ["brand", "category", "description", "name", "partNumber", "sku", "upc"].map(
            (field) => ({ [field]: { contains: term, mode: "insensitive" } })
          )
        )
      };
      const ranked = catalogSearchQuery({ ...base, query: likeForLike });
      const old = async () => {
        const count = await database.product.count({ where: previousWhere });
        const result = await database.product.findMany({
          where: previousWhere,
          orderBy: { name: "asc" },
          take: 25,
          select: { id: true }
        });
        return { count, result };
      };
      const updated = async () => {
        const count = await countCatalogProducts(ranked);
        const ids = await database.$queryRaw<{ id: string }[]>(ranked.page(25, 0));
        const result = await database.product.findMany({
          where: { status: "PUBLISHED", id: { in: ids.map(({ id }) => id) } },
          select: { id: true }
        });
        return { count, result };
      };
      expect((await old()).count).toBe(2002);
      expect((await updated()).count).toBe(2002);
      const oldTimes: number[] = [];
      const newTimes: number[] = [];
      for (let trial = 0; trial < 20; trial++) {
        const start = performance.now();
        await old();
        const intermediate = performance.now();
        await updated();
        oldTimes.push(intermediate - start);
        newTimes.push(performance.now() - intermediate);
      }
      const summarize = (times: number[]) => {
        const ordered = [...times].sort((a, b) => a - b);
        return [0.5, 0.95]
          .map((percentile) =>
            ordered[Math.ceil(ordered.length * percentile) - 1]!.toFixed(2)
          )
          .join(" / ");
      };
      console.info(
        "PostgreSQL local, 4,000 filas sintéticas, 20 repeticiones. p50/p95 anterior " +
          summarize(oldTimes) +
          " ms, V4 " +
          summarize(newTimes) +
          " ms."
      );
    } finally {
      await database.product.deleteMany({ where: { category: unique } });
      await database.$disconnect();
    }
  });
});
