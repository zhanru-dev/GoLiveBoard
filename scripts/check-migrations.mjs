/**
 * CI's migration check (docs/06, section 4). A migration written after the
 * baseline that drops, renames, changes a column's type, or updates,
 * deletes or empties rows fails CI, unless it carries a line saying it was
 * reviewed and why it is safe:
 *
 *   -- risk-reviewed: <why the running release and the data are safe>
 *
 * The deploy snapshots the database before applying such a migration.
 *
 *   node scripts/check-migrations.mjs [migrations directory]
 */
import { fileURLToPath } from "node:url";

import {
  BASELINE,
  migrationNames,
  riskyMigrations,
} from "./migration-risk.mjs";

const dir =
  process.argv[2] ??
  fileURLToPath(new URL("../apps/api/prisma/migrations", import.meta.url));
const names = migrationNames(dir).filter((name) => name > BASELINE);
const unreviewed = riskyMigrations(dir, names).filter(
  (migration) => !migration.reviewed,
);

if (unreviewed.length === 0) {
  process.stdout.write(
    `${names.length} migration(s) after ${BASELINE}: none risky without review.\n`,
  );
  process.exit(0);
}
for (const { name, risky } of unreviewed) {
  process.stderr.write(`\n${name}/migration.sql:\n`);
  for (const { statement, reason } of risky) {
    process.stderr.write(`  ${reason}: ${statement.slice(0, 160)}\n`);
  }
}
process.stderr.write(
  "\nThese can lose or rewrite data, or break the release still running. Prefer expand-and-contract" +
    " (docs/06, section 4). If it must stay, add a line to the migration:\n" +
    "  -- risk-reviewed: <why the running release and the data are safe>\n" +
    "The deploy takes a database snapshot before it applies it.\n",
);
process.exit(1);
