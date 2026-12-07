import { describe, expect, it } from "vitest";

import { isChecklistLocked } from "./checklist-lock.js";

describe("isChecklistLocked (#7)", () => {
  it("locks the checklist once the event has gone live", () => {
    expect(isChecklistLocked("LIVE")).toBe(true);
    expect(isChecklistLocked("COMPLETED")).toBe(true);
  });

  it("leaves it open while the event is prepared, or after it was cancelled", () => {
    for (const status of [
      "DRAFT",
      "CONFIGURING",
      "READY",
      "CANCELLED",
    ] as const) {
      expect(isChecklistLocked(status)).toBe(false);
    }
  });
});
