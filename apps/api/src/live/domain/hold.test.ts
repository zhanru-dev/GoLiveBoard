import { describe, expect, it } from "vitest";

import { isOnHold } from "./hold.js";

describe("isOnHold (FR-RN-9)", () => {
  const since = new Date("2026-12-01T17:30:00.000Z");

  it("is the holding slate up while the event is live", () => {
    expect(isOnHold({ status: "LIVE", onHoldSince: since })).toBe(true);
    expect(isOnHold({ status: "LIVE", onHoldSince: null })).toBe(false);
  });

  it("means nothing once the event is no longer live", () => {
    for (const status of ["READY", "COMPLETED", "CANCELLED"] as const) {
      expect(isOnHold({ status, onHoldSince: since })).toBe(false);
    }
  });
});
