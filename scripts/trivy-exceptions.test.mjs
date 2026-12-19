import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/** How far ahead an exception may run before it is looked at again. */
const MAX_DAYS = 31;
const DAY = 24 * 60 * 60 * 1000;

const { vulnerabilities = [] } = parse(
  readFileSync(new URL("../.trivyignore.yaml", import.meta.url), "utf8"),
);

// The image scan passes over these until they expire (.github/workflows/ci.yml).
describe("the image scan's exceptions", () => {
  it.each(vulnerabilities.map((entry) => [entry.id, entry]))(
    "%s names a CVE, says why, and expires within a month",
    (_id, entry) => {
      expect(entry.id).toMatch(/^(CVE-\d{4}-\d+|GHSA-[\w-]+)$/);
      expect(entry.statement?.trim()).toBeTruthy();
      expect(String(entry.expired_at)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const daysLeft =
        (Date.parse(String(entry.expired_at)) - Date.now()) / DAY;
      expect(daysLeft).toBeLessThanOrEqual(MAX_DAYS);
    },
  );

  it("are listed once each", () => {
    const ids = vulnerabilities.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
