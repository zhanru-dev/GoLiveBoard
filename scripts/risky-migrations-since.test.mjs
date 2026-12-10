import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * scripts/deploy/risky-migrations-since.mjs, which tells release.sh whether
 * the migrations it is about to apply need a snapshot first, run in a real
 * git repository: an older release, then this one with new migrations.
 */
const SCRIPT = fileURLToPath(
  new URL("./deploy/risky-migrations-since.mjs", import.meta.url),
);
const DIR = "apps/api/prisma/migrations";

function repository() {
  const root = mkdtempSync(join(tmpdir(), "risky-since-"));
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
      {
        cwd: root,
        encoding: "utf8",
      },
    ).trim();
  const add = (name, sql) => {
    mkdirSync(join(root, DIR, name), { recursive: true });
    writeFileSync(join(root, DIR, name, "migration.sql"), sql);
  };
  git("init", "--quiet");
  add("20261101000000_events", 'CREATE TABLE "events" ("id" UUID NOT NULL);');
  add("20261102000000_backfill", 'UPDATE "events" SET "id" = "id";');
  writeFileSync(
    join(root, DIR, "migration_lock.toml"),
    'provider = "postgresql"\n',
  );
  git("add", ".");
  git("commit", "--quiet", "-m", "older release");
  const older = git("rev-parse", "HEAD");
  add("20270101000000_name", 'ALTER TABLE "events" ADD COLUMN "name" TEXT;');
  add(
    "20270102000000_rename",
    'ALTER TABLE "events" RENAME COLUMN "name" TO "title";\nUPDATE "events" SET "title" = \'x\';\nUPDATE "events" SET "title" = \'y\';',
  );
  add(
    "20270103000000_trim",
    '-- risk-reviewed: no row has it\nDELETE FROM "events" WHERE "title" IS NULL;',
  );
  git("add", ".");
  git("commit", "--quiet", "-m", "this release");
  return { root, older, newer: git("rev-parse", "HEAD") };
}

function since(root, sha) {
  const result = spawnSync(process.execPath, [SCRIPT, sha], {
    cwd: root,
    encoding: "utf8",
  });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

describe("risky migrations since the running release", () => {
  it("lists the risky migrations the running release does not have, reviewed or not, once per reason", () => {
    const { root, older } = repository();
    const run = since(root, older);

    expect(run.status, run.err).toBe(0);
    expect(run.out).toBe(
      "20270102000000_rename: renames a table, column or value; updates existing rows\n" +
        "20270103000000_trim: deletes rows\n",
    );
  });

  it("lists nothing when the running release has every migration", () => {
    const { root, newer } = repository();
    const run = since(root, newer);

    expect(run.status, run.err).toBe(0);
    expect(run.out).toBe("");
  });

  it("cannot tell without the SHA of a running release", () => {
    const { root } = repository();

    for (const sha of ["", "main", "HEAD", "abc123"]) {
      const run = since(root, sha);
      expect(run.status).toBe(2);
      expect(run.out).toBe("");
      expect(run.err).toContain("Cannot tell which migrations are new");
    }
  });

  it("cannot tell when the running release's commit cannot be read", () => {
    const { root } = repository();
    const run = since(root, "f".repeat(40));

    expect(run.status).toBe(2);
    expect(run.err).toContain(`commit ${"f".repeat(40)} cannot be read`);
  });
});
