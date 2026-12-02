import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EventTime } from "./event-time";

const EVENT = {
  startsAt: "2027-03-01T18:00:00Z",
  endsAt: "2027-03-01T19:00:00Z",
  eventTimeZone: "Europe/London",
};

/**
 * Intl as Chromium 159 has it, with newer locale data than Node 26: the
 * same London winter time, named "GMT+0" where Node says "GMT".
 */
function browserNamesZonesDifferently() {
  const Native = Intl.DateTimeFormat;
  function OtherLocaleData(
    ...args: ConstructorParameters<typeof Intl.DateTimeFormat>
  ) {
    const formatter = new Native(...args);
    return {
      format: (date?: Date | number) =>
        formatter.format(date).replace(/GMT$/, "GMT+0"),
      resolvedOptions: () => formatter.resolvedOptions(),
    };
  }
  vi.stubGlobal(
    "Intl",
    Object.assign(Object.create(Intl) as typeof Intl, {
      DateTimeFormat: OtherLocaleData as unknown as typeof Intl.DateTimeFormat,
    }),
  );
}

describe("EventTime", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("hydrates without a mismatch when the browser names the zone differently from the server", async () => {
    const html = renderToString(<EventTime {...EVENT} />);
    expect(html).toContain("18:00 GMT<");
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    browserNamesZonesDifferently();
    const errors: unknown[] = [];

    await act(async () => {
      hydrateRoot(container, <EventTime {...EVENT} />, {
        onRecoverableError: (error) => errors.push(error),
      });
      await Promise.resolve();
    });

    expect(errors).toEqual([]);
  });
});
