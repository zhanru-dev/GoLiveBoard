import { createRequire } from "node:module";

import { describe, expect, it } from "vitest";

/**
 * The root vitest runs every project, the web one included, and loads the
 * web project's test environment (jsdom) from where it is itself installed.
 * So jsdom is declared in the root package.json too: declared only in
 * apps/web, npm may install it under apps/web/node_modules, out of the root
 * vitest's reach, and then no web test starts (Dependabot's lockfile in #45).
 */
const fromRootVitest = createRequire(
  new URL("../node_modules/vitest/package.json", import.meta.url),
);

describe("test dependencies", () => {
  it("the root vitest can load jsdom, the web project's environment", () => {
    expect(() => fromRootVitest.resolve("jsdom")).not.toThrow();
  });
});
