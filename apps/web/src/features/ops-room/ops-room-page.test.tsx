import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { reloadDocument } from "@/lib/document";
import { FakeEventSource } from "@/testing/event-source";
import { aReadiness, anEvent, problem } from "@/testing/events";
import { fakeRealtimeModule } from "@/testing/live";
import { INCIDENT, ROOM } from "@/testing/ops-room";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";
import { router } from "@/testing/setup";

import { OpsRoomPage } from "./ops-room-page";
import type * as MinuteChartModule from "../charts/minute-chart";

// One part made to fail on demand, to show it fails alone.
const failing = vi.hoisted(() => new Set<string>());
vi.mock("../charts/minute-chart", async (importOriginal) => {
  const actual = await importOriginal<typeof MinuteChartModule>();
  return {
    ...actual,
    MinuteChart: (props: Parameters<typeof actual.MinuteChart>[0]) => {
      if (failing.has("chart")) {
        throw new Error("The chart could not render");
      }
      return actual.MinuteChart(props);
    },
  };
});

const EVENT_ID = ROOM.event.id;
const STREAM = "https://video.example.org/live.m3u8";

vi.mock("@/features/live/realtime-connection", () => fakeRealtimeModule());
vi.mock("@/lib/document", () => ({
  loadDocument: vi.fn(),
  reloadDocument: vi.fn(),
}));
// The picture: the player itself is tested in live/player.test.tsx.
vi.mock("../live/player", () => ({
  Player: ({
    status,
    onHold,
    streamUrl,
    liveSince,
    title,
  }: {
    status: string;
    onHold?: boolean;
    streamUrl: string | null;
    liveSince?: string | null;
    title: string;
  }) => (
    <div
      role="img"
      aria-label={`${title}: ${status}${onHold === true ? " on hold" : ""}, ${streamUrl ?? "none"}`}
      data-live-since={liveSince ?? ""}
    />
  ),
}));

/** What the room asks of the API beside its stream, as Launch Control does. */
function serveEvent(task = aReadiness().task) {
  server.use(
    http.get(`*/api/v1/events/${EVENT_ID}`, () =>
      HttpResponse.json(
        anEvent({
          id: EVENT_ID,
          status: "LIVE",
          streamUrl: STREAM,
          allowedTransitions: ["COMPLETED"],
        }),
      ),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
      HttpResponse.json(aReadiness({ steps: [], task })),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/chat/messages`, () =>
      HttpResponse.json({ items: [], latestSequence: 0, nextBefore: null }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/questions`, () =>
      HttpResponse.json({ items: [], latestSequence: 0 }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/polls`, () =>
      HttpResponse.json({ items: [] }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/access-policy`, () =>
      HttpResponse.json(problem(404, "NOT_FOUND"), { status: 404 }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/question-triage-runs/latest`, () =>
      HttpResponse.json(
        {
          type: "about:blank",
          title: "Not found",
          status: 404,
          code: "NOT_FOUND",
        },
        { status: 404 },
      ),
    ),
  );
}

/** Live, before its end time: the task is to run it, with no move. */
const RUN_LIVE = {
  kind: "RUN_LIVE",
  title: "Run the event from the operations room",
  reason: "",
  outcome: "",
  canAct: true,
  section: null,
  waiting: null,
} as const;

const COMPLETE = {
  kind: "COMPLETE_EVENT",
  title: "Complete the event",
  reason: "It ended at 18:00.",
  outcome: "Its report is ready.",
  canAct: true,
  section: null,
  waiting: null,
} as const;

describe("OpsRoomPage", () => {
  beforeEach(() => {
    FakeEventSource.install();
    serveEvent();
  });

  function show() {
    renderScreen(<OpsRoomPage eventId={EVENT_ID} />, OWNER);
    const source = FakeEventSource.last();
    act(() => {
      source.open();
      source.emit("snapshot", ROOM);
    });
    return source;
  }

  it("says when attendees see the test stream, not the event (decision D)", async () => {
    renderScreen(
      <OpsRoomPage eventId={EVENT_ID} testStreamUrl={STREAM} />,
      OWNER,
    );
    act(() => {
      FakeEventSource.last().open();
      FakeEventSource.last().emit("snapshot", ROOM);
    });

    expect(
      await screen.findByText(
        "Attendees will see the test stream, a sample video, not your event.",
      ),
    ).toBeInTheDocument();
  });

  it("opens the event's stream with the session's cookies", () => {
    show();

    expect(FakeEventSource.last().url).toBe(
      `/api/v1/events/${EVENT_ID}/live-ops/stream`,
    );
    expect(FakeEventSource.last().init).toEqual({ withCredentials: true });
  });

  it("says the event is on air only while it is live", () => {
    const source = show();

    expect(screen.getByText("ON AIR")).toBeInTheDocument();
    act(() => {
      source.emit("snapshot", {
        ...ROOM,
        event: { ...ROOM.event, status: "COMPLETED" },
      });
    });
    expect(screen.queryByText("ON AIR")).toBeNull();
  });

  it("shows the backup stream's state beside the main one, only when there is one (FR-ST-5)", () => {
    const source = show();
    const figures = () =>
      screen.getByRole("region", { name: "Stream and activity" });
    expect(within(figures()).queryAllByText("Backup stream")).toHaveLength(0);

    act(() => {
      source.emit("backup_stream.status", {
        ok: false,
        checkedAt: "2026-12-01T17:05:00.000Z",
        latencyMs: 0,
        failure: "HTTP 404",
      });
    });

    expect(
      within(figures()).getAllByText("Backup stream").length,
    ).toBeGreaterThan(0);
    expect(within(figures()).getByText("Down")).toBeInTheDocument();
    expect(
      within(figures()).getByText("HTTP 404. Checked at 17:05"),
    ).toBeInTheDocument();
    expect(within(figures()).getByText("Reachable")).toBeInTheDocument();
  });

  it("shows the room from the snapshot", () => {
    show();

    expect(
      screen.getByRole("heading", { name: "Operations room: Launch" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Connection" }),
    ).toHaveTextContent("Live");
    const stream = screen.getByRole("region", { name: "Stream and activity" });
    expect(within(stream).getByText("Reachable")).toBeInTheDocument();
    expect(
      within(stream).getByText("80 ms, checked at 17:04"),
    ).toBeInTheDocument();
    const figures = screen.getByRole("region", { name: "Figures" });
    expect(
      within(figures).getByText("Peak concurrent").parentElement,
    ).toHaveTextContent(/^Peak concurrent3/);
    expect(within(figures).getByText("5 registered")).toBeInTheDocument();
    // No expected attendance was set: nothing to compare with.
    expect(within(figures).queryByText(/expected/)).toBeNull();
    expect(
      screen.getByRole("img", { name: "Viewers per minute" }),
    ).toBeInTheDocument();
    const timeline = screen
      .getByRole("heading", { name: "Timeline" })
      .parentElement?.querySelector("ol");
    expect(timeline).toHaveTextContent("17:00 Ready → Live");
  });

  it("compares the audience with the attendance expected, as it changes (#2)", () => {
    const source = show();
    act(() => {
      source.emit("snapshot", {
        ...ROOM,
        event: { ...ROOM.event, expectedAttendance: 40 },
      });
    });
    const figures = screen.getByRole("region", { name: "Figures" });
    expect(
      within(figures).getByText("5% of the 40 expected"),
    ).toBeInTheDocument();

    act(() => {
      source.emit("audience.updated", {
        current: 30,
        peak: 30,
        registered: 52,
      });
    });

    expect(
      within(figures).getByText("75% of the 40 expected"),
    ).toBeInTheDocument();
    expect(within(figures).getByText("52 registered")).toBeInTheDocument();
  });

  it("announces an incident at once, and takes it away when resolved", () => {
    const source = show();
    const section = screen.getByRole("heading", {
      name: "Open incidents",
    }).parentElement;
    const incidents = section?.querySelector("[aria-live]");
    expect(incidents).toHaveAttribute("aria-live", "assertive");
    // With none open, it is there for screen readers only: the picture
    // comes first.
    expect(section).toHaveClass("sr-only");

    act(() => {
      source.emit("incident.opened", INCIDENT);
    });
    expect(incidents).toHaveTextContent("Stream down since 17:05");
    expect(section).not.toHaveClass("sr-only");

    act(() => {
      source.emit("incident.resolved", {
        ...INCIDENT,
        resolvedAt: "2026-12-01T17:06:00.000Z",
      });
    });
    expect(incidents).toHaveTextContent("None.");
    expect(screen.getByText("Stream back")).toBeInTheDocument();
  });

  it("follows the figures as they arrive", () => {
    const source = show();

    act(() => {
      source.emit("rates.updated", {
        messagesPerMinute: 12,
        questionsPerMinute: 3,
      });
      source.emit("stream.status", {
        ok: false,
        checkedAt: "2026-12-01T17:07:00.000Z",
        latencyMs: 0,
        failure:
          "The live stream has stopped: its playlist has not changed for 30 s",
      });
    });

    const figures = screen.getByRole("region", { name: "Stream and activity" });
    expect(within(figures).getByText("12")).toBeInTheDocument();
    expect(within(figures).getByText("Down")).toBeInTheDocument();
    // Why, in words: down is not always unreachable (FR-ST-2).
    expect(figures).toHaveTextContent(
      "The live stream has stopped: its playlist has not changed for 30 s. Checked at 17:07",
    );
  });

  it("says so while the browser reconnects by itself", () => {
    const source = show();

    act(() => {
      source.fail();
    });

    expect(
      screen.getByRole("status", { name: "Connection" }),
    ).toHaveTextContent("Reconnecting…");
    // Left to the browser: not closed, no new stream, and live once back.
    expect(source.readyState).toBe(FakeEventSource.CONNECTING);
    act(() => {
      source.open();
    });
    expect(
      screen.getByRole("status", { name: "Connection" }),
    ).toHaveTextContent("Live");
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it("refreshes the session and opens the stream again when it is refused", async () => {
    let refreshed = 0;
    server.use(
      http.post("*/api/v1/auth/refresh", () => {
        refreshed += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const source = show();

    act(() => {
      source.refuse();
    });

    await expect
      .poll(() => FakeEventSource.opened.length, { timeout: 4_000 })
      .toBe(2);
    expect(refreshed).toBe(1);
  });

  it("stops, and offers to try again, once signed out", async () => {
    server.use(
      http.post("*/api/v1/auth/refresh", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Unauthenticated",
            status: 401,
            code: "UNAUTHENTICATED",
          },
          { status: 401 },
        ),
      ),
    );
    const source = show();

    act(() => {
      source.refuse();
    });

    expect(
      await screen.findByText("The live updates stopped"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Connection" }),
    ).toHaveTextContent("Disconnected");

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try again" }));
    expect(FakeEventSource.opened).toHaveLength(2);
  });

  it("never lets a broken chart hide an incident", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("reportError", vi.fn());
    failing.add("chart");
    try {
      const source = show();
      act(() => {
        source.emit("incident.opened", INCIDENT);
      });

      expect(
        screen.getByText("Something went wrong showing the audience chart."),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Open incidents" }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Stream down since/)).toBeInTheDocument();
      expect(screen.getByText("messages a minute")).toBeInTheDocument();
    } finally {
      failing.clear();
      vi.unstubAllGlobals();
    }
  });

  describe("as the live console (the owner's walkthrough, December 2026)", () => {
    it("shows what attendees see, with chat, questions and polls as tabs beside it", async () => {
      show();

      expect(
        await screen.findByRole("img", { name: `Launch: LIVE, ${STREAM}` }),
      ).toBeInTheDocument();
      // A recording plays as attendees see it: from when it went live.
      expect(
        screen.getByRole("img", { name: `Launch: LIVE, ${STREAM}` }),
      ).toHaveAttribute("data-live-since", "2026-12-01T17:00:00.000Z");
      const desk = screen.getByRole("complementary", {
        name: "Chat, questions and polls",
      });
      const tabs = await within(desk).findByRole("tablist", {
        name: "Chat, questions and polls",
      });
      const chat = within(tabs).getByRole("tab", { name: /^Chat/ });
      expect(chat).toHaveAttribute("aria-selected", "true");
      expect(within(desk).getByRole("tabpanel")).toBe(
        document.getElementById(chat.getAttribute("aria-controls") ?? ""),
      );

      // On a phone the panel follows the picture, before the figures.
      const picture = screen.getByRole("region", {
        name: "What attendees see",
      });
      const figures = screen.getByRole("region", { name: "Figures" });
      expect(picture.compareDocumentPosition(desk)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(desk.compareDocumentPosition(figures)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );

      // The tab names the chat; its heading is for screen readers.
      expect(within(desk).getByRole("heading", { name: "Chat" })).toHaveClass(
        "sr-only",
      );

      // The arrow keys move between the tabs, and the panel follows.
      chat.focus();
      await userEvent.keyboard("{ArrowRight}");
      const questions = within(tabs).getByRole("tab", { name: /^Q&A/ });
      expect(questions).toHaveFocus();
      expect(questions).toHaveAttribute("aria-selected", "true");
      expect(
        within(desk).getByRole("checkbox", { name: /wait for approval/ }),
      ).toBeVisible();
      await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
      expect(within(tabs).getByRole("tab", { name: /^Polls/ })).toHaveFocus();
    });

    it("offers the move the event needs now, then opens the report", async () => {
      serveEvent(COMPLETE);
      const moves: unknown[] = [];
      server.use(
        http.post(
          `*/api/v1/events/${EVENT_ID}/transitions`,
          async ({ request }) => {
            moves.push(await request.json());
            return HttpResponse.json(
              anEvent({ id: EVENT_ID, status: "COMPLETED" }),
            );
          },
        ),
      );
      show();
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", { name: "Complete event" }),
      );
      // Ending the event asks first (Launch Control's ConfirmTransition),
      // saying the stream keeps running at the provider (#11).
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(
        "Your encoder keeps sending the stream to your streaming provider, which may keep billing for it, until you stop it there.",
      );
      expect(dialog).toHaveTextContent(
        "Stop it in your encoder, or in your provider's dashboard.",
      );
      expect(moves).toEqual([]);
      await user.click(
        within(dialog).getByRole("button", { name: "Complete event" }),
      );

      await vi.waitFor(() => {
        expect(moves).toEqual([{ to: "COMPLETED" }]);
      });
      await vi.waitFor(() => {
        expect(router.push).toHaveBeenCalledWith(`/events/${EVENT_ID}/report`);
      });
    });

    it("offers to complete the event early while live, confirmed, with where to stop the stream (the owner's newcomer test)", async () => {
      serveEvent(RUN_LIVE);
      const moves: unknown[] = [];
      server.use(
        http.post(
          `*/api/v1/events/${EVENT_ID}/transitions`,
          async ({ request }) => {
            moves.push(await request.json());
            return HttpResponse.json(
              anEvent({ id: EVENT_ID, status: "COMPLETED" }),
            );
          },
        ),
      );
      show();
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", { name: "Complete event early" }),
      );
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(
        "It has not reached its end time. This cannot be undone.",
      );
      expect(dialog).toHaveTextContent(/keeps sending the stream/);
      expect(moves).toEqual([]);
      await user.click(
        within(dialog).getByRole("button", { name: "Complete event early" }),
      );

      await vi.waitFor(() => {
        expect(moves).toEqual([{ to: "COMPLETED" }]);
      });
    });

    it("gives the attendees' link beside the room, one click from the clipboard", async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
      });
      show();

      const share = await screen.findByRole("region", {
        name: "Share with attendees",
      });
      const link = `${window.location.origin}/e/${anEvent().slug}`;
      expect(
        within(share).getByRole("textbox", { name: "The attendees' link" }),
      ).toHaveValue(link);
      await userEvent.click(
        within(share).getByRole("button", { name: "Copy link" }),
      );
      expect(writeText).toHaveBeenCalledWith(link);
      expect(
        await screen.findByText("Link copied, ready to send."),
      ).toBeVisible();
    });

    it("offers an Analyst no early completion", async () => {
      serveEvent(RUN_LIVE);
      let asked = false;
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () => {
          asked = true;
          return HttpResponse.json(aReadiness({ steps: [], task: RUN_LIVE }));
        }),
      );
      renderScreen(<OpsRoomPage eventId={EVENT_ID} />, {
        ...OWNER,
        activeWorkspace: { ...OWNER.activeWorkspace, role: "ANALYST" },
      });
      act(() => {
        FakeEventSource.last().open();
        FakeEventSource.last().emit("snapshot", ROOM);
      });

      await screen.findByRole("region", { name: "Share with attendees" });
      await vi.waitFor(() => {
        expect(asked).toBe(true);
      });
      // Long enough for the button to show, as it does for the Owner.
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(
        screen.queryByRole("button", { name: "Complete event early" }),
      ).toBeNull();
    });

    it("offers no move to an Analyst", async () => {
      serveEvent(COMPLETE);
      let asked = false;
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () => {
          asked = true;
          return HttpResponse.json(aReadiness({ steps: [], task: COMPLETE }));
        }),
      );
      renderScreen(<OpsRoomPage eventId={EVENT_ID} />, {
        ...OWNER,
        activeWorkspace: { ...OWNER.activeWorkspace, role: "ANALYST" },
      });
      act(() => {
        FakeEventSource.last().open();
        FakeEventSource.last().emit("snapshot", ROOM);
      });

      await screen.findByRole("tablist", { name: "Chat, questions and polls" });
      await vi.waitFor(() => {
        expect(asked).toBe(true);
      });
      // Long enough for the answer to show, as it does for the Owner.
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(
        screen.queryByRole("button", { name: "Complete event" }),
      ).toBeNull();
      // Nor the holding slate's switch (FR-RN-9).
      expect(
        screen.queryByRole("button", { name: "Show the holding slate" }),
      ).toBeNull();
    });

    it("loads itself again if reached from a page whose policy blocks the stream (the real-live run, December 2026)", () => {
      const loaded = vi.spyOn(performance, "getEntriesByType").mockReturnValue([
        {
          name: "https://goliveboard.example/events",
        } as PerformanceNavigationTiming,
      ]);
      try {
        show();

        expect(reloadDocument).toHaveBeenCalledTimes(1);
      } finally {
        loaded.mockRestore();
      }
    });

    describe("the holding slate in place of the stream (FR-RN-9)", () => {
      const HELD = { ...ROOM, event: { ...ROOM.event, onHold: true } };

      function serveHold(answer?: () => Response) {
        const asked: unknown[] = [];
        server.use(
          http.put(`*/api/v1/events/${EVENT_ID}/hold`, async ({ request }) => {
            const body = (await request.json()) as { onHold: boolean };
            asked.push(body);
            return (
              answer?.() ??
              HttpResponse.json({
                onHold: body.onHold,
                since: body.onHold ? "2026-12-01T17:30:00.000Z" : null,
              })
            );
          }),
        );
        return asked;
      }

      it("keeps the stream when the operator thinks again (tested before the UI rebuild moved it)", async () => {
        const asked = serveHold();
        show();
        const user = userEvent.setup();
        const open = await screen.findByRole("button", {
          name: "Show the holding slate",
        });

        await user.click(open);
        const dialog = await screen.findByRole("alertdialog");
        await user.click(
          within(dialog).getByRole("button", { name: "Keep the stream" }),
        );

        await vi.waitFor(() => {
          expect(screen.queryByRole("alertdialog")).toBeNull();
        });
        expect(asked).toEqual([]);
        expect(open).toHaveFocus();
      });

      it("puts it up after asking, and the stream back in one click", async () => {
        const asked = serveHold();
        const source = show();
        const user = userEvent.setup();

        await user.click(
          await screen.findByRole("button", { name: "Show the holding slate" }),
        );
        const dialog = await screen.findByRole("alertdialog");
        expect(dialog).toHaveTextContent(/keeps sending the stream/);
        expect(asked).toEqual([]);
        await user.click(
          within(dialog).getByRole("button", {
            name: "Show the holding slate",
          }),
        );

        // Said at once, before the room's stream brings it.
        expect(
          await screen.findByText(
            "Attendees see the holding slate, not the stream.",
          ),
        ).toBeVisible();
        await vi.waitFor(() => {
          expect(asked).toEqual([{ onHold: true }]);
        });
        act(() => {
          source.emit("snapshot", HELD);
        });
        expect(
          screen.getByRole("img", { name: `Launch: LIVE on hold, ${STREAM}` }),
        ).toBeInTheDocument();

        await user.click(
          screen.getByRole("button", { name: "Show the stream again" }),
        );

        await vi.waitFor(() => {
          expect(asked).toEqual([{ onHold: true }, { onHold: false }]);
        });
        expect(screen.queryByRole("alertdialog")).toBeNull();
      });

      it("puts the switch back when the change is refused", async () => {
        serveHold(() =>
          HttpResponse.json(
            problem(409, "EVENT_NOT_LIVE", {
              title: "The event is not live",
              detail:
                "The holding slate can replace the stream only while the event is live.",
            }),
            { status: 409 },
          ),
        );
        show();
        const user = userEvent.setup();

        await user.click(
          await screen.findByRole("button", { name: "Show the holding slate" }),
        );
        await user.click(
          within(await screen.findByRole("alertdialog")).getByRole("button", {
            name: "Show the holding slate",
          }),
        );

        expect(
          await screen.findByText(
            "The holding slate can replace the stream only while the event is live.",
          ),
        ).toBeVisible();
        expect(
          await screen.findByRole("button", { name: "Show the holding slate" }),
        ).toBeEnabled();
        expect(
          screen.queryByText(
            "Attendees see the holding slate, not the stream.",
          ),
        ).toBeNull();
      });

      it("shows an Analyst that it is up, with no switch", async () => {
        renderScreen(<OpsRoomPage eventId={EVENT_ID} />, {
          ...OWNER,
          activeWorkspace: { ...OWNER.activeWorkspace, role: "ANALYST" },
        });
        act(() => {
          FakeEventSource.last().open();
          FakeEventSource.last().emit("snapshot", HELD);
        });

        expect(
          await screen.findByText(
            "Attendees see the holding slate, not the stream.",
          ),
        ).toBeVisible();
        await screen.findByRole("tablist", {
          name: "Chat, questions and polls",
        });
        expect(
          screen.queryByRole("button", { name: "Show the stream again" }),
        ).toBeNull();
        expect(
          screen.queryByRole("button", { name: "Show the holding slate" }),
        ).toBeNull();
      });

      it("puts its moments in the timeline", () => {
        const source = show();

        act(() => {
          source.emit("snapshot", {
            ...ROOM,
            timeline: [
              ...ROOM.timeline,
              { kind: "HOLD_STARTED", at: "2026-12-01T17:30:00.000Z" },
              { kind: "HOLD_ENDED", at: "2026-12-01T17:32:00.000Z" },
            ],
          });
        });

        const timeline = screen
          .getByRole("heading", { name: "Timeline" })
          .parentElement?.querySelector("ol");
        expect(timeline).toHaveTextContent(
          "17:30 Holding slate shown to attendees",
        );
        expect(timeline).toHaveTextContent("17:32 Stream shown again");
      });

      it("offers no switch before the event is live", async () => {
        const source = show();

        act(() => {
          source.emit("snapshot", {
            ...ROOM,
            event: { ...ROOM.event, status: "READY" },
          });
        });

        await screen.findByRole("tablist", {
          name: "Chat, questions and polls",
        });
        expect(
          screen.queryByRole("button", { name: "Show the holding slate" }),
        ).toBeNull();
      });
    });

    describe("the backup stream (FR-ST-5)", () => {
      const BACKUP = "https://backup.example.org/live.m3u8";
      const MOVED = {
        ...ROOM,
        event: { ...ROOM.event, onBackup: true },
        stream: {
          ok: false,
          checkedAt: "2026-12-01T17:31:00.000Z",
          latencyMs: 30,
          failure: "The stream did not answer",
        },
        timeline: [
          ...ROOM.timeline,
          {
            kind: "BACKUP_STARTED" as const,
            at: "2026-12-01T17:31:00.000Z",
            automatic: true,
          },
        ],
      };

      /** The event with a backup, and the switch's answers. */
      function serveBackup(answer?: () => Response) {
        const asked: unknown[] = [];
        server.use(
          http.get(`*/api/v1/events/${EVENT_ID}`, () =>
            HttpResponse.json(
              anEvent({
                id: EVENT_ID,
                status: "LIVE",
                streamUrl: STREAM,
                backupStreamUrl: BACKUP,
                allowedTransitions: ["COMPLETED"],
              }),
            ),
          ),
          http.put(
            `*/api/v1/events/${EVENT_ID}/backup`,
            async ({ request }) => {
              const body = (await request.json()) as { onBackup: boolean };
              asked.push(body);
              return (
                answer?.() ??
                HttpResponse.json({
                  onBackup: body.onBackup,
                  since: body.onBackup ? "2026-12-01T17:31:00.000Z" : null,
                })
              );
            },
          ),
        );
        return asked;
      }

      it("shows what attendees see, moved there by itself, and moves them back in one click", async () => {
        const asked = serveBackup();
        const source = show();
        const user = userEvent.setup();
        expect(
          await screen.findByRole("img", { name: `Launch: LIVE, ${STREAM}` }),
        ).toBeInTheDocument();

        act(() => {
          source.emit("snapshot", MOVED);
        });

        expect(
          screen.getByText(/^Attendees are watching the backup stream/),
        ).toHaveTextContent(
          "Attendees are watching the backup stream, moved automatically when the main stream went down at 17:31. The main stream is still down.",
        );
        expect(
          screen.getByRole("img", { name: `Launch: LIVE, ${BACKUP}` }),
        ).toBeInTheDocument();
        const timeline = screen
          .getByRole("heading", { name: "Timeline" })
          .parentElement?.querySelector("ol");
        expect(timeline).toHaveTextContent(
          "17:31 Attendees moved to the backup stream automatically",
        );

        await user.click(
          screen.getByRole("button", { name: "Back to the main stream" }),
        );

        await vi.waitFor(() => {
          expect(asked).toEqual([{ onBackup: false }]);
        });
        // Said at once, before the room's stream brings it.
        expect(
          screen.queryByText(/Attendees are watching the backup stream/),
        ).toBeNull();
      });

      it("moves them to the backup by hand, in one click", async () => {
        const asked = serveBackup();
        const source = show();
        const user = userEvent.setup();

        await user.click(
          await screen.findByRole("button", {
            name: "Move attendees to the backup",
          }),
        );

        expect(
          await screen.findByText(/^Attendees are watching the backup stream/),
        ).toBeVisible();
        await vi.waitFor(() => {
          expect(asked).toEqual([{ onBackup: true }]);
        });
        act(() => {
          source.emit("snapshot", {
            ...ROOM,
            event: { ...ROOM.event, onBackup: true },
            timeline: [
              ...ROOM.timeline,
              {
                kind: "BACKUP_STARTED",
                at: "2026-12-01T17:33:00.000Z",
                automatic: false,
              },
            ],
          });
        });
        expect(
          screen.getByText(/^Attendees are watching the backup stream/),
        ).toHaveTextContent(
          "Attendees are watching the backup stream, moved by the team at 17:33.",
        );
      });

      it("warns before a move to a backup that is down too", async () => {
        serveBackup();
        const source = show();
        await screen.findByRole("button", {
          name: "Move attendees to the backup",
        });

        act(() => {
          source.emit("snapshot", {
            ...ROOM,
            backupStream: {
              ok: false,
              checkedAt: "2026-12-01T17:31:00.000Z",
              latencyMs: 30,
              failure: "The stream did not answer",
            },
          });
        });

        expect(
          screen.getByText(
            "The backup stream is down too: attendees moved there would see nothing until it plays.",
          ),
        ).toBeVisible();
      });

      it("puts the switch back when the move is refused", async () => {
        serveBackup(() =>
          HttpResponse.json(
            problem(409, "BACKUP_STREAM_NOT_SET", {
              title: "No backup stream",
              detail: "This event has no backup stream to move attendees to.",
            }),
            { status: 409 },
          ),
        );
        show();
        const user = userEvent.setup();

        await user.click(
          await screen.findByRole("button", {
            name: "Move attendees to the backup",
          }),
        );

        expect(
          await screen.findByText(
            "This event has no backup stream to move attendees to.",
          ),
        ).toBeVisible();
        expect(
          await screen.findByRole("button", {
            name: "Move attendees to the backup",
          }),
        ).toBeEnabled();
      });

      it("shows an Analyst where attendees are, with no switch", async () => {
        serveBackup();
        renderScreen(<OpsRoomPage eventId={EVENT_ID} />, {
          ...OWNER,
          activeWorkspace: { ...OWNER.activeWorkspace, role: "ANALYST" },
        });
        act(() => {
          FakeEventSource.last().open();
          FakeEventSource.last().emit("snapshot", MOVED);
        });

        expect(
          await screen.findByText(/^Attendees are watching the backup stream/),
        ).toBeVisible();
        expect(
          screen.queryByRole("button", { name: "Back to the main stream" }),
        ).toBeNull();
      });

      it("offers nothing without a backup stream", async () => {
        show();

        await screen.findByRole("img", { name: `Launch: LIVE, ${STREAM}` });
        expect(
          screen.queryByRole("button", {
            name: "Move attendees to the backup",
          }),
        ).toBeNull();
      });
    });

    it("says how long the event has been live, every second", () => {
      vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
      vi.setSystemTime(new Date("2026-12-01T18:02:05.000Z"));
      try {
        show();
        // Live since 17:00:00 (the snapshot's timeline).
        expect(screen.getByText(/^Live for/)).toHaveTextContent(
          "Live for 1:02:05",
        );

        act(() => {
          vi.advanceTimersByTime(1000);
        });
        expect(screen.getByText(/^Live for/)).toHaveTextContent(
          "Live for 1:02:06",
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
