import { describe, expect, it } from "vitest";

import { STAGES } from "./lifecycle";

describe("STAGES", () => {
  it("puts the stages in their order", () => {
    expect(STAGES).toEqual([
      "DRAFT",
      "CONFIGURING",
      "READY",
      "LIVE",
      "COMPLETED",
    ]);
  });
});
