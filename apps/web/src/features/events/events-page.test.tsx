import type { EventPage } from "@goliveboard/contracts";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { anEvent, ANALYST, problem } from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { EventsPage } from "./events-page";

function serveEvents(pages: Record<string, EventPage>) {
  const requests: URL[] = [];
  server.use(
    http.get("*/api/v1/events", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return HttpResponse.json(pages[url.searchParams.get("cursor") ?? ""]);
    }),
  );
  return requests;
}

describe("EventsPage", () => {
  it("lists events with their status and start in the event's time zone", async () => {
    serveEvents({
      "": {
        items: [anEvent({ startsAt: "2026-07-01T17:00:00.000Z" })],
        nextCursor: null,
      },
    });
    renderScreen(<EventsPage />, OWNER);

    expect(screen.getByRole("status")).toHaveTextContent("Loading events…");
    expect(
      await screen.findByRole("link", { name: "Product launch" }),
    ).toHaveAttribute("href", `/events/${anEvent().id}`);
    expect(
      screen.getByRole("cell", { name: "Configuring" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Wed, 1 Jul 2026, 18:00 BST")).toBeInTheDocument();
  });

  it("loads the next page with the cursor", async () => {
    serveEvents({
      "": { items: [anEvent({ title: "First" })], nextCursor: "c1" },
      c1: {
        items: [
          anEvent({
            id: "0195f0a0-0000-7000-8000-0000000000e2",
            title: "Second",
          }),
        ],
        nextCursor: null,
      },
    });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Load more" }));

    expect(
      await screen.findByRole("link", { name: "Second" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "First" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Load more" }),
    ).not.toBeInTheDocument();
  });

  it("keeps Load more disabled, and says so, while the next page loads (tested before the UI rebuild moved it)", async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("*/api/v1/events", async ({ request }) => {
        if (new URL(request.url).searchParams.get("cursor") === "c1") {
          await held;
          return HttpResponse.json({
            items: [
              anEvent({
                id: "0195f0a0-0000-7000-8000-0000000000e2",
                title: "Second",
              }),
            ],
            nextCursor: null,
          });
        }
        return HttpResponse.json({
          items: [anEvent({ title: "First" })],
          nextCursor: "c1",
        });
      }),
    );
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Load more" }));

    const loading = await screen.findByRole("button", { name: "Loading…" });
    expect(loading).toBeDisabled();
    release();
    expect(
      await screen.findByRole("link", { name: "Second" }),
    ).toBeInTheDocument();
  });

  it("keeps search and filters behind one button on a phone (the first-use report, December 2026)", async () => {
    serveEvents({ "": { items: [], nextCursor: null } });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();

    const toggle = screen.getByRole("button", { name: "Search and filter" });
    const form = screen.getByRole("search");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", form.id);
    // Hidden below the small breakpoint only: wider screens show the fields.
    expect(form).toHaveClass("max-sm:hidden");

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(form).not.toHaveClass("max-sm:hidden");
  });

  it("searches and filters by status", async () => {
    const requests = serveEvents({ "": { items: [], nextCursor: null } });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();

    expect(
      await screen.findByText(
        "No events yet. Create one to start preparing it.",
      ),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search titles"), "launch");
    await user.selectOptions(screen.getByLabelText("Status"), "READY");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(
      await screen.findByText("No events match these filters."),
    ).toBeInTheDocument();
    const last = requests.at(-1);
    expect(last?.searchParams.get("q")).toBe("launch");
    expect(last?.searchParams.get("status")).toBe("READY");
  });

  it("filters by a range of days, including the last one", async () => {
    const requests = serveEvents({ "": { items: [], nextCursor: null } });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();
    await screen.findByText(/No events yet/);

    await user.type(screen.getByLabelText("Starting from"), "2026-12-01");
    await user.type(screen.getByLabelText("Until"), "2026-12-07");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await screen.findByText("No events match these filters.");
    const last = requests.at(-1);
    expect(last?.searchParams.get("from")).toBe(
      new Date("2026-12-01T00:00").toISOString(),
    );
    expect(last?.searchParams.get("to")).toBe(
      new Date("2026-12-08T00:00").toISOString(),
    );
  });

  it("refuses a range that ends before it starts", async () => {
    serveEvents({ "": { items: [], nextCursor: null } });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();
    await screen.findByText(/No events yet/);

    await user.type(screen.getByLabelText("Starting from"), "2026-12-07");
    await user.type(screen.getByLabelText("Until"), "2026-12-01");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The last day must not be before the first.",
    );
  });

  it("says when the events cannot be loaded", async () => {
    server.use(
      http.get("*/api/v1/events", () =>
        HttpResponse.json(problem(500, "INTERNAL_ERROR"), { status: 500 }),
      ),
    );
    renderScreen(<EventsPage />, OWNER);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the events.",
    );
  });

  it("clears the fields and the filters with Clear", async () => {
    serveEvents({ "": { items: [], nextCursor: null } });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();
    await screen.findByText(/No events yet/);
    await user.type(screen.getByLabelText("Search titles"), "launch");
    await user.selectOptions(screen.getByLabelText("Status"), "READY");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByText("No events match these filters.");

    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(await screen.findByText(/No events yet/)).toBeInTheDocument();
    expect(screen.getByLabelText("Search titles")).toHaveValue("");
    expect(screen.getByLabelText("Status")).toHaveValue("");
    // "No events yet" is the unfiltered list (served from the cache).
  });

  it("offers Clear filters when nothing matches, and empties the fields too", async () => {
    serveEvents({ "": { items: [], nextCursor: null } });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();
    await screen.findByText(/No events yet/);
    await user.type(screen.getByLabelText("Search titles"), "launch");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await user.click(
      await screen.findByRole("button", { name: "Clear filters" }),
    );

    expect(await screen.findByText(/No events yet/)).toBeInTheDocument();
    expect(screen.getByLabelText("Search titles")).toHaveValue("");
  });

  it("says how many are loaded, never a total the API has not given", async () => {
    serveEvents({
      "": { items: [anEvent({ title: "First" })], nextCursor: "c1" },
      c1: {
        items: [
          anEvent({
            id: "0195f0a0-0000-7000-8000-0000000000e2",
            title: "Second",
          }),
        ],
        nextCursor: null,
      },
    });
    renderScreen(<EventsPage />, OWNER);
    const user = userEvent.setup();

    expect(
      await screen.findByText("1 shown, more to load"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("2 shown")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Starts (event time zone)" }),
    ).toBeInTheDocument();
  });

  describe("live now", () => {
    function serveLive(live: EventPage, list: EventPage) {
      const requests: URL[] = [];
      server.use(
        http.get("*/api/v1/events", ({ request }) => {
          const url = new URL(request.url);
          requests.push(url);
          return HttpResponse.json(
            url.searchParams.get("status") === "LIVE" ? live : list,
          );
        }),
      );
      return requests;
    }
    const PARTNER = anEvent({
      id: "0195f0a0-0000-7000-8000-0000000000e3",
      title: "Partner briefing",
      status: "LIVE",
      startsAt: "2026-12-14T19:00:00.000Z",
      timeZone: "Europe/London",
    });

    it("puts a live event first, one step from its operations room, whatever the list shows", async () => {
      const requests = serveLive(
        { items: [PARTNER], nextCursor: null },
        { items: [anEvent()], nextCursor: null },
      );
      renderScreen(<EventsPage />, OWNER);

      const row = await screen.findByRole("region", { name: "Live now" });
      expect(row).toHaveTextContent("Partner briefing");
      expect(row).toHaveTextContent("Mon, 14 Dec 2026, 19:00 GMT");
      expect(
        screen.getByRole("link", { name: "Open operations room" }),
      ).toHaveAttribute("href", `/events/${PARTNER.id}/live`);
      expect(
        requests.some(
          (url) =>
            url.searchParams.get("status") === "LIVE" &&
            url.searchParams.get("limit") === "5",
        ),
      ).toBe(true);
    });

    it("says how many more are live", async () => {
      serveLive(
        {
          items: [
            PARTNER,
            anEvent({
              id: "0195f0a0-0000-7000-8000-0000000000e4",
              status: "LIVE",
            }),
          ],
          nextCursor: null,
        },
        { items: [], nextCursor: null },
      );
      renderScreen(<EventsPage />, OWNER);

      expect(
        await screen.findByText("1 more event is live."),
      ).toBeInTheDocument();
    });

    it("shows nothing when no event is live", async () => {
      serveLive(
        { items: [], nextCursor: null },
        { items: [anEvent()], nextCursor: null },
      );
      renderScreen(<EventsPage />, OWNER);

      await screen.findByRole("link", { name: "Product launch" });
      expect(
        screen.queryByRole("region", { name: "Live now" }),
      ).not.toBeInTheDocument();
    });
  });

  it("offers New event to Managers and Owners, not Analysts", () => {
    serveEvents({ "": { items: [], nextCursor: null } });
    const { unmount } = renderScreen(<EventsPage />, OWNER);
    expect(screen.getByRole("link", { name: "New event" })).toBeInTheDocument();
    unmount();

    renderScreen(<EventsPage />, ANALYST);
    expect(
      screen.queryByRole("link", { name: "New event" }),
    ).not.toBeInTheDocument();
  });
});
