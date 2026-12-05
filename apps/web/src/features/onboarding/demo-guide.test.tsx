import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OWNER, renderScreen } from "@/testing/render";
import { router } from "@/testing/setup";
import { server } from "@/testing/server";

import { DemoGuide } from "./demo-guide";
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

  it("asks first, then resets the shared demo and the guide's ticks", async () => {
    let resets = 0;
    server.use(
      http.post("*/api/v1/demo/reset", () => {
        resets += 1;
        return new HttpResponse(null, { status: 204 });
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

    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/events");
    });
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
