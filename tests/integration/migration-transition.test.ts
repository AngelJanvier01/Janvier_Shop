import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { describe, expect, it } from "vitest";

const isolated = process.env.JANVIER_FORENSIC_DB_TEST === "1" &&
  process.env.DATABASE_URL === "postgresql://janvier_test:janvier_test_only@127.0.0.1:55484/janvier_test?schema=public";

describe.skipIf(!isolated)("migration from historical data", () => {
  it("preserves old outbox and diagnostic rows across the existing additive migrations", async () => {
    const name = `janvier_transition_${randomBytes(6).toString("hex")}`;
    const base = "postgresql://janvier_test:janvier_test_only@127.0.0.1:55484/";
    const admin = new Client({ connectionString: base + "janvier_test" });
    await admin.connect();
    let created = false;
    let db: Client | undefined;
    try {
      await admin.query(`CREATE DATABASE "${name}"`);
      created = true;
      db = new Client({ connectionString: base + name });
      await db.connect();
      const root = join(process.cwd(), "prisma", "migrations");
      const migrations = (await readdir(root, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
      for (const migration of migrations.filter((item) => item < "20261201000100")) {
        await db.query(await readFile(join(root, migration, "migration.sql"), "utf8"));
      }
      await db.query(`INSERT INTO "DiagnosticRequest" (id, "contactName", email, service, message, "updatedAt")
        VALUES ('old-request', 'Ficticio', 'fixture@example.test', 'Prueba', 'Dato de prueba', now())`);
      await db.query(`INSERT INTO "EmailOutbox" (id, kind, recipient, subject, html, text, "dedupeKey", "updatedAt")
        VALUES ('old-alert', 'ADMIN_OPERATIONS_ALERT', 'fixture@example.test', 'Ficticio', '', '',
        'operations-monitor:web-public:alert:fixture:recipient', now())`);
      for (const migration of migrations.filter((item) => item >= "20261201000100")) {
        await db.query(await readFile(join(root, migration, "migration.sql"), "utf8"));
      }
      const rows = await db.query(`SELECT status::text, source::text FROM "DiagnosticRequest" WHERE id='old-request'`);
      expect(rows.rows).toEqual([{ status: "NEW", source: "CONTACT_FORM" }]);
      const outbox = await db.query(`SELECT count(*)::int AS count FROM "EmailOutbox" WHERE id='old-alert'`);
      expect(outbox.rows[0].count).toBe(1);
      expect((await db.query(`SELECT count(*)::int AS count FROM "ForensicIncident"`)).rows[0].count).toBe(0);
    } finally {
      if (db) await db.end();
      if (created) await admin.query(`DROP DATABASE "${name}"`);
      await admin.end();
    }
  }, 60_000);
});
