import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OWNER, renderScreen } from "@/testing/render";
import { router } from "@/testing/setup";
import { server } from "@/testing/server";

import { DemoGuide, RESET_POLL_MS } from "./demo-guide";
import { PUBLIC, remember } from "./visits";

const DEMO = {
  ...OWNER,
  activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
};
const event = (id: string, slug: string, status: string) => ({
  id,
  slug,
  title: slug,
  status,
  startsAt: "2026-11-29T15:00:00.000Z",
  endsAt: "2026-11-29T16:30:00.000Z",
  timeZone: "Europe/London",
  owner: null,
});

describe("DemoGuide", () => {
  beforeEach(() => {
    window.localStorage.clear();
    server.use(
      http.get("*/api/v1/events", () =>
        HttpResponse.json({
          items: [
            event(
              "0195f0a0-0000-7000-8000-0000000000e1",
              "autumn",
              "CONFIGURING",
            ),
            event(
              "0195f0a0-0000-7000-8000-0000000000e2",
              "conference",
              "COMPLETED",
            ),
          ],
          nextCursor: null,
        }),
      ),
    );
  });

  it("leads to the seeded events, and ticks a step once it is done", async () => {
    renderScreen(<DemoGuide />, DEMO);
    // Loading is not an event that has ended: all five steps are there.
    expect(screen.getByText("0 of 5")).toBeInTheDocument();
    expect(screen.queryByText(/The demo's event has ended/)).toBeNull();

    // Before the events load, the steps lead to the list; then to the seed.
    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: "Open the report" }),
      ).toHaveAttribute(
        "href",
        "/events/0195f0a0-0000-7000-8000-0000000000e2/report",
      );
    });
    expect(screen.getByText("0 of 5")).toBeInTheDocument();

    act(() => {
      remember(PUBLIC, "registered");
    });
    expect(screen.getByText("1 of 5")).toBeInTheDocument();
    expect(screen.getByText("Done:")).toBeInTheDocument();
  });

  it("says the steps that need the demo's event are gone once it has ended, and leads past them (the first-use recheck, December 2026)", async () => {
    server.use(
      http.get("*/api/v1/events", () =>
        HttpResponse.json({
          items: [
            event(
              "0195f0a0-0000-7000-8000-0000000000e1",
              "autumn",
              "COMPLETED",
            ),
            event(
              "0195f0a0-0000-7000-8000-0000000000e2",
              "conference",
              "COMPLETED",
            ),
          ],
          nextCursor: null,
        }),
      ),
    );
    renderScreen(<DemoGuide />, DEMO);
    act(() => {
      remember(DEMO.activeWorkspace.workspaceId, "launch-control");
    });

    expect(await screen.findByText("1 of 2")).toBeInTheDocument();
    expect(screen.getByText(/The demo's event has ended/)).toBeInTheDocument();
    expect(screen.queryByText("Register as an attendee")).toBeNull();
    expect(
      screen.queryByRole("link", { name: /Open the public page/ }),
    ).toBeNull();
    // Folded, the next step is the report, not a link to the events list.
    expect(
      screen.getByText("Next:").parentElement?.parentElement,
    ).toHaveTextContent("Next: Read last week's report");
  });

  describe("where it starts", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    /** A screen where the guide sits beside the page (`xl`), or not. */
    function screenIsWide(wide: boolean) {
      vi.spyOn(window, "matchMedia").mockImplementation(
        (query: string) =>
          ({
            matches: wide && query === "(min-width: 80rem)",
            media: query,
            onchange: null,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            dispatchEvent: () => false,
          }) as Partial<MediaQueryList> as MediaQueryList,
      );
    }
    const guide = () =>
      screen.getByText("Try it in 2 minutes").closest("details");

    it("starts as its one-line summary above the page, on a phone", async () => {
      screenIsWide(false);
      renderScreen(<DemoGuide />, DEMO);

      await screen.findByText("0 of 5");
      expect(guide()).not.toHaveAttribute("open");
    });

    it("keeps the next step one tap away while folded on a phone (the first-use report, December 2026)", async () => {
      screenIsWide(false);
      renderScreen(<DemoGuide />, DEMO);

      // Once the events have loaded, the event to prepare is named.
      await screen.findAllByRole("link", { name: /^Continue preparing / });
      const line = screen.getByText("Next:").closest("p");
      const next = within(line as HTMLElement).getByRole("link", {
        name: /^Continue preparing /,
      });
      expect(next).toHaveAttribute(
        "href",
        "/events/0195f0a0-0000-7000-8000-0000000000e1",
      );
      expect(next.closest("details")).toBeNull();
      expect(next.parentElement).toHaveTextContent(
        "Next: Open an event's Launch Control",
      );
      // Once it is done, the next one.
      act(() => {
        remember(DEMO.activeWorkspace.workspaceId, "launch-control");
      });
      expect(
        screen.getByText("Next:").parentElement?.parentElement,
      ).toHaveTextContent("Next: Clear a blocker");
    });

    it("says no next step where the steps are listed: opened, or beside the page", async () => {
      screenIsWide(true);
      renderScreen(<DemoGuide />, DEMO);

      await screen.findByText("0 of 5");
      expect(screen.queryByText("Next:")).toBeNull();
    });

    it("starts open beside the page, on a wide screen", async () => {
      screenIsWide(true);
      renderScreen(<DemoGuide />, DEMO);

      await screen.findByText("0 of 5");
      expect(guide()).toHaveAttribute("open");
    });

    it("stays open on a phone once it has been opened there", async () => {
      screenIsWide(false);
      remember(DEMO.activeWorkspace.workspaceId, "demo-guide-opened");
      renderScreen(<DemoGuide />, DEMO);

      await screen.findByText("0 of 5");
      expect(guide()).toHaveAttribute("open");
    });
  });
});

describe("starting the demo again", () => {
  beforeEach(() => {
    window.localStorage.clear();
    server.use(
      http.get("*/api/v1/events", () =>
        HttpResponse.json({ items: [], nextCursor: null }),
      ),
    );
  });

  it("asks first, then has the shared demo started again, says so until it has, and clears the guide's ticks", async () => {
    let resets = 0;
    const requestedAt = "2026-12-06T18:00:00.000Z";
    // The worker resets it: the first look finds the reset before, the
    // second one after the request.
    const finished = ["2026-12-06T03:00:00.000Z", "2026-12-06T18:00:02.000Z"];
    let looks = 0;
    server.use(
      http.post("*/api/v1/demo/reset", () => {
        resets += 1;
        return HttpResponse.json({ requestedAt }, { status: 202 });
      }),
      http.get("*/api/v1/demo/reset", () => {
        const resetAt = finished[Math.min(looks, finished.length - 1)];
        looks += 1;
        return HttpResponse.json({ resetAt });
      }),
    );
    remember(DEMO.activeWorkspace.workspaceId, "demo-guide-opened");
    remember(DEMO.activeWorkspace.workspaceId, "task-done");
    remember(PUBLIC, "registered");
    renderScreen(<DemoGuide />, DEMO);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Start the demo again" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/others using it right now/);
    expect(resets).toBe(0);
    await user.click(
      within(dialog).getByRole("button", { name: "Start again" }),
    );

    expect(
      await screen.findByText(/Starting the demo again/),
    ).toBeInTheDocument();
    await waitFor(
      () => {
        expect(router.push).toHaveBeenCalledWith("/events");
      },
      { timeout: 4 * RESET_POLL_MS },
    );
    // Not before the demo had started again.
    expect(looks).toBe(2);
    expect(resets).toBe(1);
    expect(
      window.localStorage.getItem(
        `goliveboard:${DEMO.activeWorkspace.workspaceId}:task-done`,
      ),
    ).toBeNull();
    expect(
      window.localStorage.getItem("goliveboard:public:registered"),
    ).toBeNull();
  });
});
