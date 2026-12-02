import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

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
});
