import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OWNER, renderScreen } from "@/testing/render";
import { router } from "@/testing/setup";
import { server } from "@/testing/server";

import { AppShell } from "../shell/app-shell";
import { DemoGuide, DemoNotice, RESET_POLL_MS } from "./demo-guide";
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
    // The Events page's notice names the report next, not the events list.
    renderScreen(<DemoNotice onOpenGuide={vi.fn()} />, DEMO);
    await waitFor(() => {
      expect(
        screen.getByText("Next:").parentElement?.parentElement,
      ).toHaveTextContent("Next: Read last week's report");
    });
  });

  describe("on demand (the UI rebuild: the guide opens in a drawer)", () => {
    it("says in the Events page's notice that the demo is shared and reset, in full", () => {
      renderScreen(<DemoNotice onOpenGuide={vi.fn()} />, DEMO);

      expect(screen.getByRole("note")).toHaveTextContent(
        "A shared demo workspace: others see your changes. Resets daily at 03:00 UK time.",
      );
    });

    it("keeps the next step one tap away in that notice (the first-use report, December 2026)", async () => {
      renderScreen(<DemoNotice onOpenGuide={vi.fn()} />, DEMO);

      // Once the events have loaded, the event to prepare is named.
      const next = await screen.findByRole("link", {
        name: /^Continue preparing /,
      });
      expect(next).toHaveAttribute(
        "href",
        "/events/0195f0a0-0000-7000-8000-0000000000e1",
      );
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

    it("opens the guide from the notice", async () => {
      const open = vi.fn();
      renderScreen(<DemoNotice onOpenGuide={open} />, DEMO);

      await userEvent.click(screen.getByRole("button", { name: "Guide" }));
      expect(open).toHaveBeenCalledOnce();
    });

    it("lists every step in the guide itself, with no folded summary", async () => {
      renderScreen(<DemoGuide />, DEMO);

      await screen.findByText("0 of 5");
      expect(screen.getAllByRole("listitem")).toHaveLength(5);
      expect(screen.queryByText("Next:")).toBeNull();
      expect(document.querySelector("details")).toBeNull();
    });

    it("opens as a drawer, which Escape closes, giving focus back to the button", async () => {
      const user = userEvent.setup();
      renderScreen(
        <AppShell me={DEMO}>
          <p>Page</p>
        </AppShell>,
      );

      const button = screen.getByRole("button", { name: "Demo guide" });
      await user.click(button);
      const drawer = await screen.findByRole("dialog", {
        name: "Try it in 2 minutes",
      });
      expect(await within(drawer).findByText("0 of 5")).toBeInTheDocument();

      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      expect(button).toHaveFocus();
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
