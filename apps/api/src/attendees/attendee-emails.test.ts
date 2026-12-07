import { describe, expect, it } from "vitest";

import { timeChangeEmail } from "./attendee-emails.js";

const ORIGIN = "https://goliveboard.test";

describe("timeChangeEmail (FR-EV-5)", () => {
  const event = {
    slug: "launch-ab12cd",
    title: "Product launch",
    startsAt: new Date("2026-12-01T18:00:00.000Z"),
    endsAt: new Date("2026-12-01T19:30:00.000Z"),
    timeZone: "Europe/London",
  };

  it("says when the event now runs, in its own time zone, and that nothing is needed", () => {
    const message = timeChangeEmail("ada@example.com", event, ORIGIN);

    expect(message.to).toBe("ada@example.com");
    expect(message.subject).toBe("New time: Product launch");
    expect(message.text).toBe(
      [
        "The time of Product launch has changed. It now runs on Tuesday, 1 December 2026, from 18:00 to 19:30 (Greenwich Mean Time).",
        "",
        "You are still registered: there is nothing to do. Join here when it starts:",
        `${ORIGIN}/e/launch-ab12cd`,
      ].join("\n"),
    );
  });

  it("names both days when it ends on another, as its attendees' clocks read", () => {
    const message = timeChangeEmail(
      "ada@example.com",
      {
        ...event,
        startsAt: new Date("2026-12-02T03:00:00.000Z"),
        endsAt: new Date("2026-12-02T06:00:00.000Z"),
        timeZone: "America/New_York",
      },
      ORIGIN,
    );

    expect(message.text).toContain(
      "It now runs from Tuesday, 1 December 2026 at 22:00 to Wednesday, 2 December 2026 at 01:00 (Eastern Standard Time).",
    );
  });
});
