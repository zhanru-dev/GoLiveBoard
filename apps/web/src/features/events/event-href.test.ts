import { describe, expect, it } from "vitest";

import { eventHref } from "./events-table";

describe("where an event opens (the owner's walkthrough, December 2026)", () => {
  const id = "0195f0a0-0000-7000-8000-000000000001";

  it("opens a live event in its operations room, an ended one at its report", () => {
    expect(eventHref({ id, status: "LIVE" })).toBe(`/events/${id}/live`);
    expect(eventHref({ id, status: "COMPLETED" })).toBe(`/events/${id}/report`);
  });

  it("opens one being prepared in Launch Control", () => {
    for (const status of [
      "DRAFT",
      "CONFIGURING",
      "READY",
      "ARCHIVED",
      "CANCELLED",
    ] as const) {
      expect(eventHref({ id, status })).toBe(`/events/${id}`);
    }
  });
});
