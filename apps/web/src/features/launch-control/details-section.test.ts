import { describe, expect, it } from "vitest";

import {
  asksAboutAttendees,
  people,
  savedMessage,
  timeChangeable,
} from "./details-section";

describe("asksAboutAttendees (#8, FR-EV-5)", () => {
  const registered = { status: "READY", confirmedAttendees: 3 } as const;

  it("asks when the start or the end moves, for an event people registered for", () => {
    expect(asksAboutAttendees(registered, { startsAt: "x" })).toBe(true);
    expect(asksAboutAttendees(registered, { endsAt: "x" })).toBe(true);
    expect(
      asksAboutAttendees(
        { status: "CONFIGURING", confirmedAttendees: 1 },
        { startsAt: "x", title: "y" },
      ),
    ).toBe(true);
  });

  it("does not ask when the time stays, nobody registered, or the event will not run as planned", () => {
    expect(asksAboutAttendees(registered, { title: "y" })).toBe(false);
    expect(
      asksAboutAttendees(
        { status: "READY", confirmedAttendees: 0 },
        { startsAt: "x" },
      ),
    ).toBe(false);
    for (const status of ["DRAFT", "LIVE", "COMPLETED", "CANCELLED"] as const) {
      expect(
        asksAboutAttendees(
          { status, confirmedAttendees: 3 },
          { startsAt: "x" },
        ),
        status,
      ).toBe(false);
    }
  });
});

describe("timeChangeable", () => {
  it("offers changing the time until the event goes live", () => {
    expect(
      (
        [
          "DRAFT",
          "CONFIGURING",
          "READY",
          "LIVE",
          "COMPLETED",
          "CANCELLED",
          "ARCHIVED",
        ] as const
      ).filter(timeChangeable),
    ).toEqual(["DRAFT", "CONFIGURING", "READY"]);
  });
});

describe("savedMessage", () => {
  it("says who will be emailed only when they will be", () => {
    expect(savedMessage({ startsAt: "x", notifyAttendees: true }, 12)).toBe(
      "Event details saved. 12 people will get an email with the new time.",
    );
    expect(savedMessage({ startsAt: "x", notifyAttendees: false }, 12)).toBe(
      "Event details saved",
    );
    expect(savedMessage({ title: "y" }, 12)).toBe("Event details saved");
  });
});

describe("people", () => {
  it("counts people in words", () => {
    expect(people(1)).toBe("1 person");
    expect(people(12)).toBe("12 people");
  });
});
