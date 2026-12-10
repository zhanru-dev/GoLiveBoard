/**
 * Prints the risky migrations (scripts/migration-risk.mjs) that this
 * checkout has and the release running on the host does not: the ones the
 * deploy is about to apply. release.sh snapshots the database first when
 * it prints any.
 *
 *   node scripts/deploy/risky-migrations-since.mjs <running release's SHA>
 *
 * Run from the repository root. Exit 0: the list (one "name: reasons" per
 * line, nothing when none). Exit 2: it cannot tell (no running release, or
 * its commit cannot be read), so the caller should assume the worst.
 */
import { execFileSync } from "node:child_process";

import { migrationNames, riskyMigrations } from "../migration-risk.mjs";

const DIR = "apps/api/prisma/migrations";
const running = process.argv[2] ?? "";

function cannotTell(why) {
  process.stderr.write(`Cannot tell which migrations are new: ${why}\n`);
  process.exit(2);
}

if (!/^[0-9a-f]{40}$/.test(running)) {
  cannotTell(`"${running}" is not the SHA of a running release`);
}

const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

let applied;
try {
  try {
    git("cat-file", "-e", `${running}^{commit}`);
  } catch {
    // The deploy's checkout is shallow: fetch just that commit.
    git("fetch", "--quiet", "--depth=1", "origin", running);
  }
  applied = new Set(
    git("ls-tree", "--name-only", `${running}:${DIR}`)
      .split("\n")
      .filter((name) => name !== ""),
  );
} catch (error) {
  cannotTell(
    `commit ${running} cannot be read (${String(error.stderr ?? error.message).trim()})`,
  );
}

const pending = migrationNames(DIR).filter((name) => !applied.has(name));
for (const { name, risky } of riskyMigrations(DIR, pending)) {
  process.stdout.write(
    `${name}: ${[...new Set(risky.map((found) => found.reason))].join("; ")}\n`,
  );
}
