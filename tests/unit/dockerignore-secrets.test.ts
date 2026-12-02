import { readFile } from "node:fs/promises";
import { posix, resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("Docker build context secret exclusions", () => {
  it("excludes real env files while retaining committed examples", async () => {
    const source = await readFile(resolve(process.cwd(), ".dockerignore"), "utf8");
    expect(source).toContain(".env*");
    expect(source).toContain("!.env.example");
    expect(source).toContain("!.env.production.example");
  });

  it("keeps backup and private storage paths out of operations and build", async () => {
    const ignore = await readFile(resolve(process.cwd(), ".dockerignore"), "utf8");
    const dockerfile = await readFile(resolve(process.cwd(), "Dockerfile"), "utf8");
    expect(ignore.split(/\r?\n/)).toEqual(
      expect.arrayContaining([
        "**/backups",
        "**/*.dump",
        "**/*.age",
        "customer-documents",
        "proposal-assets",
        "**/.env*"
      ])
    );
    expect(dockerfile).not.toMatch(/^COPY\s+\.\s+\./m);
    expect(dockerfile).toContain("FROM build AS operations");
  });

  it("blocks synthetic private paths while keeping source migrations and authorized routes", async () => {
    const rules = (await readFile(resolve(process.cwd(), ".dockerignore"), "utf8"))
      .split(/\r?\n/)
      .filter((rule) => rule && !rule.startsWith("#"));
    function excluded(path: string) {
      const parts = path.split("/");
      const ancestry = parts.map((_, index) => parts.slice(0, index + 1).join("/"));
      return rules.reduce((discard, rule) => {
        const inclusion = rule.startsWith("!");
        const pattern = inclusion ? rule.slice(1) : rule;
        return ancestry.some((segment) => posix.matchesGlob(segment, pattern))
          ? !inclusion
          : discard;
      }, false);
    }
    for (const fake of [
      ".env.production",
      ".npmrc",
      "scripts/private/customer-documents/synthetic.pdf",
      "public/backups/synthetic.sql",
      "public/synthetic.tar.gz",
      "public/synthetic.gpg",
      "scripts/synthetic.dump.age.part-0000",
      "customer-documents/synthetic.pdf",
      "nested/.env.local",
      "secrets/synthetic.key"
    ])
      expect(excluded(fake), fake).toBe(true);
    for (const required of [
      ".env.production.example",
      "prisma/migrations/20261201000100_spei_customer_message/migration.sql",
      "app/api/admin/customer-documents/[documentId]/route.ts"
    ])
      expect(excluded(required), required).toBe(false);
  });
});
