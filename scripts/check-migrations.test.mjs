import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  BASELINE,
  migrationNames,
  riskyMigrations,
  riskyStatements,
} from "./migration-risk.mjs";

const reasons = (sql) => riskyStatements(sql).map((found) => found.reason);
const MIGRATIONS = fileURLToPath(
  new URL("../apps/api/prisma/migrations", import.meta.url),
);

describe("risky SQL in a migration", () => {
  it.each([
    ['DROP TABLE "notes";', "drops a table, schema, type or view"],
    ['DROP TYPE "Role";', "drops a table, schema, type or view"],
    ['ALTER TABLE "events" DROP COLUMN "title";', "drops a column"],
    [
      'ALTER TABLE "events" ADD COLUMN "name" TEXT,\nDROP COLUMN "title";',
      "drops a column",
    ],
    [
      'ALTER TABLE "events" RENAME COLUMN "title" TO "name";',
      "renames a table, column or value",
    ],
    [
      'ALTER TABLE "events" RENAME TO "sessions";',
      "renames a table, column or value",
    ],
    [
      "ALTER TYPE \"Role\" RENAME VALUE 'ADMIN' TO 'OWNER';",
      "renames a table, column or value",
    ],
    [
      'ALTER TABLE "events" ALTER COLUMN "capacity" TYPE BIGINT;',
      "changes a column's type",
    ],
    [
      'ALTER TABLE "events" ALTER COLUMN "capacity" SET DATA TYPE BIGINT;',
      "changes a column's type",
    ],
    ['UPDATE "events" SET "title" = \'x\';', "updates existing rows"],
    ['update "events" set "title" = \'x\';', "updates existing rows"],
    [
      'WITH old AS (SELECT 1) UPDATE "events" SET "title" = \'x\';',
      "updates existing rows",
    ],
    ['DELETE FROM "events" WHERE "id" IS NULL;', "deletes rows"],
    ['WITH old AS (SELECT 1) DELETE FROM "events";', "deletes rows"],
    ['TRUNCATE "events";', "empties a table"],
  ])("finds %s", (sql, reason) => {
    expect(reasons(sql)).toEqual([reason]);
  });

  it.each([
    'CREATE TABLE "a" ("id" UUID NOT NULL, CONSTRAINT "a_pkey" PRIMARY KEY ("id"));',
    'ALTER TABLE "a" ADD CONSTRAINT "a_b_fkey" FOREIGN KEY ("b") REFERENCES "b"("id") ON DELETE CASCADE ON UPDATE CASCADE;',
    'ALTER TABLE "a" ADD COLUMN "c" INTEGER NOT NULL DEFAULT 0;',
    'CREATE INDEX "a_c_idx" ON "a"("c");',
    'DROP INDEX "a_c_idx";',
    'ALTER TABLE "a" DROP CONSTRAINT "a_b_fkey";',
    'ALTER TABLE "a" ALTER COLUMN "c" DROP DEFAULT, ALTER COLUMN "c" DROP NOT NULL;',
    'ALTER TABLE "a" ALTER COLUMN "c" SET NOT NULL;',
    'INSERT INTO "a" ("id") SELECT "id" FROM "b";',
    '-- DROP TABLE "a"; and the column\'s old name\nSELECT 1;',
    '/* UPDATE "a" SET x = 1; */ SELECT 1;',
    'INSERT INTO "notes" ("text") VALUES (\'-- DROP TABLE a; UPDATE a\');',
  ])("lets %s through", (sql) => {
    expect(reasons(sql)).toEqual([]);
  });

  it("finds each risky statement of a migration, with its text", () => {
    const found = riskyStatements(
      '-- Backfill\nUPDATE "a" SET "c" = 1;\nCREATE INDEX "i" ON "a"("c");\nALTER TABLE "a"\n  DROP COLUMN "d";\n',
    );

    expect(found).toEqual([
      { statement: 'UPDATE "a" SET "c" = 1', reason: "updates existing rows" },
      {
        statement: 'ALTER TABLE "a" DROP COLUMN "d"',
        reason: "drops a column",
      },
    ]);
  });

  it("finds the backfills in migrations written before the check", () => {
    const names = migrationNames(MIGRATIONS).filter((name) => name <= BASELINE);
    const risky = riskyMigrations(MIGRATIONS, names).map(
      (migration) => migration.name,
    );

    expect(names).toContain(BASELINE);
    expect(risky).toContain("20261117160000_triage_spend");
    expect(risky).not.toContain("20261113150000_events");
  });
});

function migrations(files) {
  const dir = mkdtempSync(join(tmpdir(), "migrations-"));
  for (const [name, sql] of Object.entries(files)) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, "migration.sql"), sql);
  }
  writeFileSync(join(dir, "migration_lock.toml"), 'provider = "postgresql"\n');
  return dir;
}

function check(dir) {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./check-migrations.mjs", import.meta.url)), dir],
    {
      encoding: "utf8",
    },
  );
  return { status: result.status, log: result.stdout + result.stderr };
}

describe("CI's migration check", () => {
  it("passes the repository's migrations", () => {
    const run = check(MIGRATIONS);

    expect(run.status, run.log).toBe(0);
  });

  it("fails a new migration with risky SQL, naming it and what it does", () => {
    const run = check(
      migrations({
        "20270101000000_rename":
          'ALTER TABLE "events" RENAME COLUMN "title" TO "name";',
      }),
    );

    expect(run.status).toBe(1);
    expect(run.log).toContain("20270101000000_rename/migration.sql");
    expect(run.log).toContain(
      'renames a table, column or value: ALTER TABLE "events" RENAME COLUMN "title" TO "name"',
    );
    expect(run.log).toContain("-- risk-reviewed:");
  });

  it("passes a risky migration that says it was reviewed, and why", () => {
    const run = check(
      migrations({
        "20270101000000_backfill":
          '-- risk-reviewed: fills a new column; the old code never reads it\nUPDATE "events" SET "name" = "title";',
      }),
    );

    expect(run.status, run.log).toBe(0);
  });

  it("does not count a review line without a reason", () => {
    const run = check(
      migrations({
        "20270101000000_backfill":
          '-- risk-reviewed:\nUPDATE "events" SET "name" = "title";',
      }),
    );

    expect(run.status).toBe(1);
  });

  it("judges only migrations written after the baseline", () => {
    const run = check(
      migrations({
        [BASELINE]: 'UPDATE "events" SET "name" = "title";',
        "20261101000000_older": 'DROP TABLE "notes";',
        "20270101000000_safe": 'ALTER TABLE "events" ADD COLUMN "name" TEXT;',
      }),
    );

    expect(run.status, run.log).toBe(0);
    expect(run.log).toContain("1 migration(s) after");
  });
});

describe("where the check runs", () => {
  it("is part of npm run check, which CI's quality job runs", () => {
    const scripts = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ).scripts;

    expect(scripts.check).toContain("npm run check:migrations");
    expect(scripts["check:migrations"]).toBe(
      "node scripts/check-migrations.mjs",
    );
  });
});
