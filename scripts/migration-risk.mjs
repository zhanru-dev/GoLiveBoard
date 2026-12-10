/**
 * Which SQL in a migration can lose or rewrite data, or break the release
 * still running (docs/06, section 4: expand-and-contract). Used by CI
 * (scripts/check-migrations.mjs) and by the deploy, which takes a database
 * snapshot before it applies such a migration.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The last migration written before this check existed. Older ones are
 * applied everywhere and must not change (Prisma keeps their checksums),
 * so CI judges only migrations named after it.
 */
export const BASELINE = "20261208220000_email_delivery";

/** A line in a migration that says its risky SQL was reviewed, and why it is safe. */
export const REVIEWED = /^[ \t]*--[ \t]*risk-reviewed:[ \t]*\S/im;

const RULES = [
  [
    /^DROP\s+(TABLE|SCHEMA|TYPE|MATERIALIZED\s+VIEW|VIEW)\b/,
    "drops a table, schema, type or view",
  ],
  [/^ALTER\s+TABLE\b[\s\S]*\bDROP\s+COLUMN\b/, "drops a column"],
  [
    /^ALTER\s+(TABLE|TYPE)\b[\s\S]*\bRENAME\b/,
    "renames a table, column or value",
  ],
  [
    /^ALTER\s+TABLE\b[\s\S]*\bALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b/,
    "changes a column's type",
  ],
  [/^(WITH\b[\s\S]*\)\s*)?UPDATE\b/, "updates existing rows"],
  [/^(WITH\b[\s\S]*\)\s*)?DELETE\b/, "deletes rows"],
  [/^TRUNCATE\b/, "empties a table"],
];

/** The statements of a migration, without comments or string contents. */
function statements(sql) {
  // One pass, so a quote inside a comment, or "--" inside a string, is read
  // as what it is.
  return sql
    .replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (token) =>
      token.startsWith("'") ? "''" : " ",
    )
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter((statement) => statement !== "");
}

/** Each risky statement of a migration's SQL, with what makes it risky. */
export function riskyStatements(sql) {
  const found = [];
  for (const statement of statements(sql)) {
    const rule = RULES.find(([pattern]) =>
      pattern.test(statement.toUpperCase()),
    );
    if (rule !== undefined) {
      found.push({ statement, reason: rule[1] });
    }
  }
  return found;
}

/** The migration directories in `dir`, in the order Prisma applies them. */
export function migrationNames(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/**
 * The migrations among `names` whose SQL is risky: `{ name, reviewed,
 * risky: [{ statement, reason }] }`.
 */
export function riskyMigrations(dir, names) {
  const found = [];
  for (const name of names) {
    const sql = readFileSync(join(dir, name, "migration.sql"), "utf8");
    const risky = riskyStatements(sql);
    if (risky.length > 0) {
      found.push({ name, reviewed: REVIEWED.test(sql), risky });
    }
  }
  return found;
}
