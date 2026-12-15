import type {
  CurrentTaskKind,
  EventDetail,
  PreparationStep,
  Readiness,
  RunbookTask,
} from "@goliveboard/contracts";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import {
  ANALYST,
  aReadiness,
  anEvent,
  EVENT_ID,
  problem,
} from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { FakeRealtimeConnection, fakeRealtimeModule } from "@/testing/live";
import { server } from "@/testing/server";
import { loadDocument } from "@/lib/document";
import { router } from "@/testing/setup";

import { LaunchControlPage } from "./launch-control-page";
import type * as ReadinessCardModule from "./readiness-card";
import { SAMPLE_STREAMS } from "@/lib/sample-streams";

vi.mock("@/lib/document", () => ({
  loadDocument: vi.fn(),
  reloadDocument: vi.fn(),
}));

vi.mock("@/features/live/realtime-connection", () => fakeRealtimeModule());

// One part made to fail on demand, to show it fails alone.
const failing = vi.hoisted(() => new Set<string>());
vi.mock("./readiness-card", async (importOriginal) => {
  const actual = await importOriginal<typeof ReadinessCardModule>();
  return {
    ...actual,
    ReadinessCard: (props: Parameters<typeof actual.ReadinessCard>[0]) => {
      if (failing.has("readiness")) {
        throw new Error("The readiness card could not render");
      }
      return actual.ReadinessCard(props);
    },
  };
});

const GRACE_ID = "0195f0a0-0000-7000-8000-0000000000a9";

const TASK = {
  id: "0195f0a0-0000-7000-8000-0000000000f1",
  eventId: EVENT_ID,
  title: "Rehearse the opening",
  isCritical: true,
  status: "TODO" as const,
  position: 1,
  owner: null,
  dueAt: null,
  completedAt: null,
  completedBy: null,
  version: 4,
};

/** A critical check someone has confirmed (#7). */
const CONFIRMED = {
  ...TASK,
  id: "0195f0a0-0000-7000-8000-0000000000f3",
  title: "Test the stream",
  status: "DONE" as const,
  position: 3,
  completedAt: "2026-12-01T16:45:00.000Z",
  completedBy: {
    userId: "0195f0a0-0000-7000-8000-000000000002",
    name: "Grace Hopper",
  },
};

const MARK_READY = {
  kind: "MARK_READY",
  title: "Mark the event ready",
  reason:
    "Nothing blocks it. The 15 points left are improvements, not requirements.",
  outcome: "Your team sees the event is ready.",
  canAct: true,
  section: null,
  waiting: null,
} as const;

/**
 * Opens a setting from the rail's second group, Event settings: one at a
 * time, beside the steps (the design package's rail, which replaced All
 * settings). Those that are a step's form open as that step instead.
 */
async function openSetting(label: string) {
  const settings = await screen.findByRole("navigation", {
    name: "Event settings",
  });
  await userEvent.click(within(settings).getByRole("button", { name: label }));
}

/** Opens a step that is not the current one from the list: its form. */
async function openStep(title: string) {
  const steps = await screen.findByRole("navigation", {
    name: "Preparation steps",
  });
  await userEvent.click(
    within(steps).getByRole("button", { name: new RegExp(`^${title}:`) }),
  );
  return screen.findByRole("region", { name: title });
}

/** Every request Launch Control makes, answered with a fresh event. */
function serveEvent(
  event: EventDetail = anEvent(),
  readiness: Readiness = aReadiness(),
) {
  server.use(
    http.get(`*/api/v1/events/${EVENT_ID}`, () => HttpResponse.json(event)),
    http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
      HttpResponse.json(readiness),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
      HttpResponse.json([TASK]),
    ),
    http.get(
      `*/api/v1/events/${EVENT_ID}/access-policy`,
      () => new HttpResponse(null, { status: 204 }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/stream/checks`, () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/incidents`, () =>
      HttpResponse.json([]),
    ),
    http.get(
      `*/api/v1/events/${EVENT_ID}/assets/holding-slate`,
      () => new HttpResponse(null, { status: 204 }),
    ),
    http.get("*/api/v1/workspace/members", () => HttpResponse.json([])),
    http.get(`*/api/v1/events/${EVENT_ID}/attendees`, () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get(`*/api/v1/events/${EVENT_ID}/invitations`, () =>
      HttpResponse.json([]),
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
  );
}

describe("LaunchControlPage", () => {
  it("puts the score above the work, with its evidence a click away", async () => {
    serveEvent(anEvent({ status: "DRAFT" }));
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

    const card = await screen.findByRole("complementary", {
      name: "Readiness score",
    });
    expect(within(card).getByText("35")).toBeInTheDocument();
    // The summary until asked for the details (the first-use recheck,
    // December 2026: at 320 x 640 the criteria ran past the first view).
    expect(within(card).queryByRole("list", { name: "Criteria" })).toBeNull();
    // jsdom's name computation drops the space a browser keeps.
    const details = within(card).getByRole("button", {
      name: /^Show ?Scoring details$/,
    });
    await userEvent.click(details);
    const criteria = within(card).getByRole("list", { name: "Criteria" });
    expect(
      document.getElementById(details.getAttribute("aria-controls") ?? ""),
    ).toContainElement(criteria);
    expect(
      within(criteria).getByText("No access policy has been set."),
    ).toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole("button", { name: /^Hide ?Scoring details$/ }),
    );
    expect(within(card).queryByRole("list", { name: "Criteria" })).toBeNull();
    // One score on the page, whatever is opened.
    expect(
      screen.getAllByRole("complementary", { name: "Readiness score" }),
    ).toHaveLength(1);
  });

  it("shows the readiness score and its evidence, but no next actions of its own", async () => {
    serveEvent();
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

    const card = await screen.findByRole("complementary", {
      name: "Readiness score",
    });
    expect(within(card).getByText("1 blocking check")).toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole("button", { name: /Scoring details/ }),
    );
    expect(
      within(card).getByText("No access policy has been set."),
    ).toBeInTheDocument();
    expect(within(card).getByText("Blocker")).toBeInTheDocument();
    // Ordered by points, they contradicted the current task.
    expect(within(card).queryByText("Next actions")).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Choose who can register." }),
    ).toBeNull();
  });

  it("links to the operations room, and to the report once completed", async () => {
    serveEvent();
    const { unmount } = renderScreen(
      <LaunchControlPage eventId={EVENT_ID} />,
      OWNER,
    );
    await userEvent.click(await screen.findByText("Event pages"));
    const pages = await screen.findByRole("navigation", {
      name: "Event pages",
    });
    expect(
      within(pages).getByRole("link", { name: "Operations room" }),
    ).toHaveAttribute("href", `/events/${EVENT_ID}/live`);
    expect(within(pages).queryByRole("link", { name: "Report" })).toBeNull();
    unmount();

    serveEvent(anEvent({ status: "COMPLETED", allowedTransitions: [] }));
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await userEvent.click(await screen.findByText("Event pages"));
    expect(await screen.findByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      `/events/${EVENT_ID}/report`,
    );
  });

  it("offers the demo its test stream instead of an address field", async () => {
    serveEvent();
    const demo = {
      ...OWNER,
      activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
    };
    const { unmount } = renderScreen(
      <LaunchControlPage
        eventId={EVENT_ID}
        demoStreamUrl="https://test-streams.example.com/demo.m3u8"
      />,
      demo,
    );
    await openStep("Confirm the video stream");

    expect(
      await screen.findByRole("button", { name: "Check the sample video" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Video playback link")).toBeNull();
    unmount();

    // Without a test stream, the demo cannot set one at all.
    serveEvent();
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, demo);
    await openStep("Confirm the video stream");
    expect(
      await screen.findByText(/Stream checks are switched off in the demo/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Check the sample video" }),
    ).toBeNull();
  });

  describe("a test stream for workspaces without one (decision D)", () => {
    const TEST_STREAM = "https://test-streams.example.com/sample.m3u8";
    const IN_USE =
      "Attendees will see the test stream, a sample video, not your event.";
    const GO_LIVE = {
      kind: "GO_LIVE",
      title: "Go live",
      reason: "The stream is reachable and the event starts at 18:00.",
      outcome: "Attendees see the stream.",
      canAct: true,
      section: null,
      waiting: null,
    } as const;

    it("is one click away while there is no stream, and labelled once in use", async () => {
      let event = anEvent({ streamUrl: null });
      serveEvent(event);
      const puts: unknown[] = [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}`, () => HttpResponse.json(event)),
        http.put(`*/api/v1/events/${EVENT_ID}/stream`, async ({ request }) => {
          puts.push(await request.json());
          event = anEvent({ streamUrl: TEST_STREAM, version: 4 });
          return HttpResponse.json(event);
        }),
      );
      renderScreen(
        <LaunchControlPage eventId={EVENT_ID} demoStreamUrl={TEST_STREAM} />,
        OWNER,
      );
      await openStep("Confirm the video stream");
      expect(screen.queryByText(IN_USE)).toBeNull();

      await userEvent.click(
        await screen.findByRole("button", { name: "Try a test stream" }),
      );

      await vi.waitFor(() => {
        expect(puts).toEqual([{ url: TEST_STREAM }]);
      });
      expect(
        (await screen.findAllByText(IN_USE, { exact: false })).length,
      ).toBeGreaterThan(0);
      expect(
        screen.queryByRole("button", { name: "Try a test stream" }),
      ).toBeNull();
    });

    it("is not offered where the deployment has none, or once a stream is set", async () => {
      serveEvent(anEvent({ streamUrl: null }));
      const { unmount } = renderScreen(
        <LaunchControlPage eventId={EVENT_ID} />,
        OWNER,
      );
      await openStep("Confirm the video stream");
      expect(
        await screen.findByLabelText("Video playback link"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Try a test stream" }),
      ).toBeNull();
      unmount();

      serveEvent(
        anEvent({ streamUrl: "https://stream.example.com/live.m3u8" }),
      );
      renderScreen(
        <LaunchControlPage eventId={EVENT_ID} demoStreamUrl={TEST_STREAM} />,
        OWNER,
      );
      await openStep("Confirm the video stream");
      expect(
        await screen.findByLabelText("Video playback link"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Try a test stream" }),
      ).toBeNull();
      expect(screen.queryByText(IN_USE, { exact: false })).toBeNull();
    });

    it("offers public sample streams for trying things out, one click into either field (the owner's newcomer test)", async () => {
      serveEvent(anEvent({ streamUrl: null }));
      const puts: unknown[] = [];
      server.use(
        http.put(`*/api/v1/events/${EVENT_ID}/stream`, async ({ request }) => {
          puts.push(await request.json());
          return HttpResponse.json(
            anEvent({
              streamUrl: SAMPLE_STREAMS[0].url,
              backupStreamUrl: SAMPLE_STREAMS[1].url,
              version: 4,
            }),
          );
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openStep("Confirm the video stream");
      const user = userEvent.setup();

      await user.click(
        await screen.findByText("Just testing? Use a sample stream"),
      );
      await user.click(
        screen.getByRole("button", {
          name: "Use a recording as the video link",
        }),
      );
      await user.click(
        screen.getByRole("button", { name: "Use a live stream as the backup" }),
      );

      expect(screen.getByLabelText("Video playback link")).toHaveValue(
        SAMPLE_STREAMS[0].url,
      );
      expect(
        screen.getByLabelText("Backup playback link (optional)"),
      ).toHaveValue(SAMPLE_STREAMS[1].url);
      // Nothing is saved until asked.
      expect(puts).toEqual([]);
      await user.click(
        screen.getByRole("button", { name: "Save and check link" }),
      );
      await vi.waitFor(() => {
        expect(puts).toEqual([
          { url: SAMPLE_STREAMS[0].url, backupUrl: SAMPLE_STREAMS[1].url },
        ]);
      });
    });

    it("asks before going live with it", async () => {
      serveEvent(
        anEvent({
          status: "READY",
          streamUrl: TEST_STREAM,
          allowedTransitions: ["LIVE", "CONFIGURING", "CANCELLED"],
        }),
        aReadiness({ blockers: [], steps: [], task: GO_LIVE }),
      );
      const moves: unknown[] = [];
      server.use(
        http.post(
          `*/api/v1/events/${EVENT_ID}/transitions`,
          async ({ request }) => {
            moves.push(await request.json());
            return HttpResponse.json(anEvent({ status: "LIVE" }));
          },
        ),
      );
      renderScreen(
        <LaunchControlPage eventId={EVENT_ID} demoStreamUrl={TEST_STREAM} />,
        OWNER,
      );
      const user = userEvent.setup();

      await user.click(await screen.findByRole("button", { name: "Go live" }));
      const dialog = await screen.findByRole("alertdialog", {
        name: "Go live?",
      });
      expect(dialog).toHaveTextContent(IN_USE);
      expect(moves).toEqual([]);
      await user.click(within(dialog).getByRole("button", { name: "Go live" }));

      await vi.waitFor(() => {
        expect(moves).toEqual([{ to: "LIVE" }]);
      });
    });

    it("says so before going live early with it, too", async () => {
      serveEvent(
        anEvent({
          status: "READY",
          streamUrl: TEST_STREAM,
          allowedTransitions: ["LIVE", "CONFIGURING", "CANCELLED"],
        }),
        aReadiness({
          blockers: [],
          steps: [],
          task: {
            ...GO_LIVE,
            kind: "WAIT_FOR_START",
            title: "Ready: nothing to do until an hour before the start",
          },
        }),
      );
      renderScreen(
        <LaunchControlPage eventId={EVENT_ID} demoStreamUrl={TEST_STREAM} />,
        OWNER,
      );
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", { name: "More actions" }),
      );
      await user.click(screen.getByRole("button", { name: "Go live early" }));

      expect(await screen.findByRole("alertdialog")).toHaveTextContent(IN_USE);
    });

    it("goes live at once with the event's own stream, and in the demo", async () => {
      for (const [streamUrl, me] of [
        ["https://stream.example.com/live.m3u8", OWNER],
        [
          TEST_STREAM,
          {
            ...OWNER,
            activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
          },
        ],
      ] as const) {
        serveEvent(
          anEvent({
            status: "READY",
            streamUrl,
            allowedTransitions: ["LIVE", "CONFIGURING", "CANCELLED"],
          }),
          aReadiness({ blockers: [], steps: [], task: GO_LIVE }),
        );
        const moves: unknown[] = [];
        server.use(
          http.post(
            `*/api/v1/events/${EVENT_ID}/transitions`,
            async ({ request }) => {
              moves.push(await request.json());
              return HttpResponse.json(anEvent({ status: "LIVE" }));
            },
          ),
        );
        const { unmount } = renderScreen(
          <LaunchControlPage eventId={EVENT_ID} demoStreamUrl={TEST_STREAM} />,
          me,
        );

        await userEvent.click(
          await screen.findByRole("button", { name: "Go live" }),
        );

        await vi.waitFor(() => {
          expect(moves).toEqual([{ to: "LIVE" }]);
        });
        expect(screen.queryByRole("alertdialog")).toBeNull();
        expect(screen.queryByText(IN_USE, { exact: false })).toBeNull();
        unmount();
      }
    });
  });

  it("lists the blockers when going ready is refused", async () => {
    // Offered, then refused: a blocker came back in between.
    serveEvent(anEvent(), aReadiness({ blockers: [], task: MARK_READY }));
    server.use(
      http.post(`*/api/v1/events/${EVENT_ID}/transitions`, () =>
        HttpResponse.json(
          problem(409, "EVENT_HAS_BLOCKERS", {
            title: "The event has unresolved hard blockers",
            detail: "Resolve the blockers before moving the event to READY.",
            blockers: [
              {
                criterion: "STREAM_REACHABLE",
                evidence: "No stream URL has been set.",
              },
            ],
          }),
          { status: 409 },
        ),
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Mark ready" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Resolve the blockers before moving the event to READY.",
    );
    expect(
      within(alert).getByText("No stream URL has been set."),
    ).toBeInTheDocument();
  });

  it("asks before cancelling", async () => {
    serveEvent();
    const moves: unknown[] = [];
    server.use(
      http.post(
        `*/api/v1/events/${EVENT_ID}/transitions`,
        async ({ request }) => {
          moves.push(await request.json());
          return HttpResponse.json(anEvent({ status: "CANCELLED" }));
        },
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "More actions" }),
    );
    await user.click(screen.getByRole("button", { name: "Cancel event" }));
    expect(moves).toEqual([]);
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Cancel event",
      }),
    );

    await vi.waitFor(() => {
      expect(moves).toEqual([{ to: "CANCELLED" }]);
    });
  });

  it("completes a task with the version it was loaded at", async () => {
    serveEvent();
    let ifMatch: string | null = null;
    let body: unknown;
    server.use(
      http.patch(`*/api/v1/runbook-tasks/${TASK.id}`, async ({ request }) => {
        ifMatch = request.headers.get("if-match");
        body = await request.json();
        return HttpResponse.json({ ...TASK, status: "DONE", version: 5 });
      }),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await openSetting("Checklist");
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("checkbox", {
        name: "Rehearse the opening done",
      }),
    );

    await vi.waitFor(() => {
      expect(body).toEqual({ status: "DONE" });
    });
    expect(ifMatch).toBe('"4"');
  });

  describe("task owners and due times (FR-LC-1)", () => {
    const GRACE = {
      membershipId: "0195f0a0-0000-7000-8000-0000000000b2",
      userId: "0195f0a0-0000-7000-8000-000000000002",
      name: "Grace Hopper",
      email: "grace@example.com",
      role: "MANAGER" as const,
      joinedAt: "2026-11-13T10:00:00.000Z",
    };

    it("adds a task with an owner and a due time in the event's zone", async () => {
      serveEvent();
      let body: unknown;
      server.use(
        http.get("*/api/v1/workspace/members", () =>
          HttpResponse.json([GRACE]),
        ),
        http.post(
          `*/api/v1/events/${EVENT_ID}/runbook-tasks`,
          async ({ request }) => {
            body = await request.json();
            return HttpResponse.json(TASK, { status: 201 });
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Checklist");
      const user = userEvent.setup();

      await user.type(
        await screen.findByLabelText("New check"),
        "Brief the speakers",
      );
      const owner = await screen.findByRole("combobox", {
        name: "Assigned to",
      });
      await within(owner).findByRole("option", { name: "Grace Hopper" });
      await user.selectOptions(owner, GRACE.userId);
      await user.type(screen.getByLabelText("Due"), "2026-07-01T17:00");
      await user.click(screen.getByRole("button", { name: "Add task" }));

      await vi.waitFor(() => {
        expect(body).toEqual({
          title: "Brief the speakers",
          isCritical: false,
          ownerUserId: GRACE.userId,
          // 17:00 in London in July is 16:00 UTC.
          dueAt: "2026-07-01T16:00:00.000Z",
        });
      });
    });

    it("shows a task's owner and due time, and changes only what was edited", async () => {
      serveEvent();
      server.use(
        http.get("*/api/v1/workspace/members", () =>
          HttpResponse.json([GRACE]),
        ),
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json([
            {
              ...TASK,
              owner: { userId: GRACE.userId, name: GRACE.name },
              dueAt: "2026-12-01T17:00:00.000Z",
            },
          ]),
        ),
      );
      let patch: { body?: unknown; ifMatch?: string | null } = {};
      server.use(
        http.patch(`*/api/v1/runbook-tasks/${TASK.id}`, async ({ request }) => {
          patch = {
            body: await request.json(),
            ifMatch: request.headers.get("if-match"),
          };
          return HttpResponse.json(TASK);
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Checklist");
      const user = userEvent.setup();

      const details = await screen.findByText(/Assigned to Grace Hopper/);
      expect(details).toHaveTextContent(
        "Assigned to Grace Hopper · Due Tue, 1 Dec 2026, 17:00 GMT",
      );
      await user.click(
        screen.getByRole("button", { name: "Edit Rehearse the opening" }),
      );
      const due = await screen.findAllByLabelText("Due");
      // The editor's field comes first; the add-task form's is below it.
      const editorDue = due[0];
      if (editorDue === undefined) throw new Error("No due field");
      expect(editorDue).toHaveValue("2026-12-01T17:00");
      await user.clear(editorDue);
      await user.type(editorDue, "2026-12-01T16:30");
      await user.click(screen.getByRole("button", { name: "Save task" }));

      await vi.waitFor(() => {
        expect(patch).toEqual({
          body: { dueAt: "2026-12-01T16:30:00.000Z" },
          ifMatch: '"4"',
        });
      });
    });

    it("never pairs an open draft with a newer version of the task", async () => {
      const OTHER = {
        ...TASK,
        id: "0195f0a0-0000-7000-8000-0000000000f2",
        title: "Test the stream",
        position: 2,
        version: 1,
      };
      let stored: RunbookTask[] = [TASK, OTHER];
      serveEvent();
      const patches: { id: string; body: unknown; ifMatch: string | null }[] =
        [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json(stored),
        ),
        http.patch(
          "*/api/v1/runbook-tasks/:id",
          async ({ request, params }) => {
            const ifMatch = request.headers.get("if-match");
            patches.push({
              id: String(params.id),
              body: await request.json(),
              ifMatch,
            });
            const current = stored.find((task) => task.id === params.id);
            if (ifMatch !== `"${String(current?.version)}"`) {
              return HttpResponse.json(problem(412, "PRECONDITION_FAILED"), {
                status: 412,
              });
            }
            return HttpResponse.json(current);
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Checklist");
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", {
          name: "Edit Rehearse the opening",
        }),
      );
      // A colleague renames the task; then something refreshes the runbook.
      stored = [
        { ...TASK, title: "Rehearse the welcome", version: 5 },
        { ...OTHER, status: "DONE", version: 2 },
      ];
      await user.click(
        screen.getByRole("checkbox", { name: "Test the stream done" }),
      );
      expect(
        await screen.findByText(
          "Someone else changed this task while you were editing it.",
        ),
      ).toBeInTheDocument();
      const editorDue = (await screen.findAllByLabelText("Due"))[0];
      if (editorDue === undefined) throw new Error("No due field");
      await user.type(editorDue, "2026-12-01T16:30");
      await user.click(screen.getByRole("button", { name: "Save task" }));

      // The old draft goes with the old version, so it is refused, and the
      // colleague's title is never sent back over theirs.
      await vi.waitFor(() => {
        expect(patches.filter((patch) => patch.id === TASK.id)).toEqual([
          {
            id: TASK.id,
            body: { dueAt: "2026-12-01T16:30:00.000Z" },
            ifMatch: '"4"',
          },
        ]);
      });
      await user.click(
        screen.getByRole("button", { name: "Start again from their version" }),
      );
      expect(screen.getByLabelText("Check")).toHaveValue(
        "Rehearse the welcome",
      );
      expect(
        screen.queryByText(
          "Someone else changed this task while you were editing it.",
        ),
      ).not.toBeInTheDocument();
    });
  });

  it("creates the access policy without a version, then saves with one", async () => {
    serveEvent();
    const ifMatches: (string | null)[] = [];
    let stored: { privacyNoticeVersion: string; version: number } | null = null;
    const policy = () => ({
      mode: "PUBLIC",
      allowedDomains: [],
      privacyNoticeVersion: stored?.privacyNoticeVersion ?? "",
      version: stored?.version ?? 0,
      updatedAt: "2026-11-13T09:00:00.000Z",
    });
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/access-policy`, () =>
        stored === null
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(policy()),
      ),
      http.put(
        `*/api/v1/events/${EVENT_ID}/access-policy`,
        async ({ request }) => {
          ifMatches.push(request.headers.get("if-match"));
          const body = (await request.json()) as {
            privacyNoticeVersion: string;
          };
          stored = {
            privacyNoticeVersion: body.privacyNoticeVersion,
            version: (stored?.version ?? 0) + 1,
          };
          return HttpResponse.json(policy());
        },
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    const user = userEvent.setup();

    // The current step: its form is in the card. A first policy needs only
    // the choice, and starts at version 1 of the notice.
    const editor = within(
      await screen.findByRole("region", { name: "What to do now" }),
    );
    await editor.findByRole("radio", { name: "Anyone can register" });
    expect(editor.queryByLabelText("Privacy notice version")).toBeNull();
    await user.click(
      editor.getByRole("button", { name: "Save registration rules" }),
    );
    await vi.waitFor(() => {
      expect(stored).toEqual({ privacyNoticeVersion: "1", version: 1 });
    });
    // Once set, the notice's version can change too, with the version.
    await user.click(await editor.findByText("Privacy notice version: 1"));
    const notice = editor.getByLabelText("Privacy notice version");
    expect(notice).toHaveValue("1");
    await user.clear(notice);
    await user.type(notice, "2026-12");
    await user.click(
      editor.getByRole("button", { name: "Save registration rules" }),
    );

    await vi.waitFor(() => {
      expect(ifMatches).toEqual([null, '"1"']);
    });
  });

  it("uploads the holding slate to storage, then asks the API to verify it", async () => {
    serveEvent();
    const steps: string[] = [];
    server.use(
      http.post(
        `*/api/v1/events/${EVENT_ID}/assets/holding-slate`,
        async ({ request }) => {
          steps.push(`start ${JSON.stringify(await request.json())}`);
          return HttpResponse.json(
            {
              assetId: "0195f0a0-0000-7000-8000-0000000000a5",
              url: "http://storage.test/slates/a5?signature=x",
              method: "PUT",
              headers: { "Content-Type": "image/png" },
              expiresAt: "2026-11-13T09:05:00.000Z",
            },
            { status: 201 },
          );
        },
      ),
      http.put("http://storage.test/slates/a5", ({ request }) => {
        steps.push(`upload ${String(request.headers.get("content-type"))}`);
        return new HttpResponse(null, { status: 200 });
      }),
      http.post(
        "*/api/v1/assets/0195f0a0-0000-7000-8000-0000000000a5/complete",
        () => {
          steps.push("complete");
          return HttpResponse.json({
            id: "0195f0a0-0000-7000-8000-0000000000a5",
            kind: "HOLDING_SLATE",
            status: "READY",
            contentType: "image/png",
            sizeBytes: 4,
            createdAt: "2026-11-13T09:00:00.000Z",
            updatedAt: "2026-11-13T09:00:00.000Z",
          });
        },
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await openStep("Add the image attendees see before the start");
    const user = userEvent.setup();

    await user.upload(
      await screen.findByLabelText("Upload an image"),
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "slate.png", {
        type: "image/png",
      }),
    );

    await vi.waitFor(() => {
      expect(steps).toEqual([
        'start {"contentType":"image/png","sizeBytes":4}',
        "upload image/png",
        "complete",
      ]);
    });
  });

  it("refuses a file that is not an accepted image before uploading", async () => {
    serveEvent();
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await openStep("Add the image attendees see before the start");
    const user = userEvent.setup({ applyAccept: false });

    await user.upload(
      await screen.findByLabelText("Upload an image"),
      new File(["<svg/>"], "slate.svg", { type: "image/svg+xml" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose a JPEG, PNG or WebP image.",
    );
  });

  it.each([
    { bytes: 0, type: "image/png", message: "This file is empty" },
    {
      bytes: 5 * 1024 * 1024 + 1,
      type: "image/png",
      message: "5 MB or smaller",
    },
    // The picker offers images only, but "All files" lets anything through.
    { bytes: 10, type: "image/gif", message: "Choose a JPEG, PNG or WebP" },
    {
      bytes: 10,
      type: "application/pdf",
      message: "Choose a JPEG, PNG or WebP",
    },
  ])(
    "explains a $type file of $bytes bytes before requesting an upload",
    async ({ bytes, type, message }) => {
      serveEvent();
      const issueLink = vi.fn(() => new HttpResponse(null, { status: 500 }));
      server.use(
        http.post(
          `*/api/v1/events/${EVENT_ID}/assets/holding-slate`,
          issueLink,
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openStep("Add the image attendees see before the start");
      await userEvent
        .setup({ applyAccept: false })
        .upload(
          await screen.findByLabelText("Upload an image"),
          new File([new Uint8Array(bytes)], "opening", { type }),
        );
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(issueLink).not.toHaveBeenCalled();
    },
  );

  it("shows Analysts the event without anything they could change", async () => {
    serveEvent();
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, ANALYST);

    expect(
      await screen.findByRole("heading", { name: "Product launch" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Mark ready" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Change the time" }),
    ).toBeNull();
    await openSetting("Checklist");
    expect(
      await screen.findByRole("checkbox", {
        name: "Rehearse the opening done",
      }),
    ).toBeDisabled();
    expect(screen.queryByLabelText("New check")).not.toBeInTheDocument();
    await openStep("Add the image attendees see before the start");
    expect(screen.queryByLabelText("Upload an image")).not.toBeInTheDocument();
    // None uploaded (the API has no content): said so, not an error.
    expect(await screen.findByText("No holding slate yet.")).toBeVisible();
    await openSetting("Event details");
    expect(
      await screen.findByRole("button", { name: "Save details" }),
    ).toBeDisabled();
  });

  it("saves registration from the settings once it is no longer a step, with a list (tested before the UI rebuild restyled it)", async () => {
    serveEvent(anEvent(), aReadiness({ steps: [] }));
    const bodies: unknown[] = [];
    server.use(
      http.put(
        `*/api/v1/events/${EVENT_ID}/access-policy`,
        async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json({
            mode: "EMAIL_DOMAIN",
            allowedDomains: ["example.com"],
            privacyNoticeVersion: "2026-12",
            version: 1,
            updatedAt: "2026-11-13T09:00:00.000Z",
          });
        },
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await openSetting("Registration");
    const user = userEvent.setup();

    await user.selectOptions(
      await screen.findByLabelText("Who can register"),
      "Only these email domains",
    );
    await user.type(
      screen.getByLabelText("Allowed email domains"),
      "example.com",
    );
    await user.click(
      screen.getByRole("button", { name: "Save access policy" }),
    );

    await vi.waitFor(() => {
      expect(bodies).toEqual([
        expect.objectContaining({
          mode: "EMAIL_DOMAIN",
          allowedDomains: ["example.com"],
        }),
      ]);
    });
  });

  it("saves only what changed, so a time in a repeated hour does not move", async () => {
    // 06:30Z is the second 01:30 of the night New York's clocks go back.
    serveEvent(
      anEvent({
        timeZone: "America/New_York",
        startsAt: "2026-11-01T06:30:00.000Z",
        endsAt: "2026-11-01T08:00:00.000Z",
      }),
    );
    let body: unknown;
    server.use(
      http.patch(`*/api/v1/events/${EVENT_ID}`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(anEvent({ version: 4 }));
      }),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await openSetting("Event details");
    const user = userEvent.setup();

    const title = await screen.findByLabelText("Title", { exact: true });
    expect(screen.getByLabelText("The second 01:30 (UTC−05:00)")).toBeChecked();
    await user.clear(title);
    await user.type(title, "Renamed launch");
    await user.click(screen.getByRole("button", { name: "Save details" }));

    await vi.waitFor(() => {
      expect(body).toEqual({ title: "Renamed launch" });
    });
  });

  describe("a change of time (#8, FR-EV-5)", () => {
    /** Serves the event, and records what each save sends. */
    function serveSaves(event = anEvent()) {
      serveEvent(event);
      const bodies: unknown[] = [];
      server.use(
        http.patch(`*/api/v1/events/${EVENT_ID}`, async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json({ ...event, version: event.version + 1 });
        }),
      );
      return bodies;
    }

    /** Moves the start an hour later, from the details form. */
    async function moveStart() {
      const starts = await screen.findByLabelText("Starts", {
        selector: "input",
      });
      fireEvent.change(starts, { target: { value: "2026-12-01T19:00" } });
      await userEvent.click(
        screen.getByRole("button", { name: "Save details" }),
      );
    }

    it("opens the details at the times from the header", async () => {
      serveEvent(anEvent({ status: "READY" }));
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      await userEvent.click(
        await screen.findByRole("button", { name: "Change the time" }),
      );

      expect(
        await screen.findByRole("heading", { name: "Details" }),
      ).toBeInTheDocument();
      await vi.waitFor(() => {
        expect(document.activeElement).toHaveAttribute("name", "startsLocal");
      });
    });

    it("is not offered once the event has gone live", async () => {
      serveEvent(anEvent({ status: "LIVE", allowedTransitions: [] }));
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      expect(
        await screen.findByRole("heading", { name: "Product launch" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Change the time" }),
      ).toBeNull();
    });

    it("asks first when people have registered, and emails them unless told not to", async () => {
      const bodies = serveSaves(
        anEvent({ status: "READY", confirmedAttendees: 12 }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Event details");
      const user = userEvent.setup();

      await moveStart();
      const question = await screen.findByRole("alertdialog", {
        name: "Change the time?",
      });
      expect(question).toHaveTextContent(
        "12 people have registered for this event.",
      );
      const email = within(question).getByRole("checkbox", {
        name: "Email them the new time",
      });
      expect(email).toBeChecked();
      await user.click(
        within(question).getByRole("button", { name: "Change the time" }),
      );

      await vi.waitFor(() => {
        expect(bodies).toEqual([
          { startsAt: "2026-12-01T19:00:00.000Z", notifyAttendees: true },
        ]);
      });
      expect(
        await screen.findByText(
          "Event details saved. 12 people will get an email with the new time.",
        ),
      ).toBeInTheDocument();
    });

    it("can move the time without telling anyone, or think again", async () => {
      const bodies = serveSaves(
        anEvent({ status: "CONFIGURING", confirmedAttendees: 1 }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Event details");
      const user = userEvent.setup();

      await moveStart();
      let question = await screen.findByRole("alertdialog");
      expect(question).toHaveTextContent(
        "1 person has registered for this event.",
      );
      await user.click(
        within(question).getByRole("button", { name: "Cancel" }),
      );
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(bodies).toEqual([]);

      await user.click(screen.getByRole("button", { name: "Save details" }));
      question = await screen.findByRole("alertdialog");
      await user.click(
        within(question).getByRole("checkbox", {
          name: "Email them the new time",
        }),
      );
      expect(question).toHaveTextContent(
        "They will not be told. The event page shows the new time.",
      );
      await user.click(
        within(question).getByRole("button", { name: "Change the time" }),
      );

      await vi.waitFor(() => {
        expect(bodies).toEqual([
          { startsAt: "2026-12-01T19:00:00.000Z", notifyAttendees: false },
        ]);
      });
      // An earlier test's toast may still be showing: sonner's are global.
      expect(
        await screen.findAllByText("Event details saved"),
      ).not.toHaveLength(0);
    });

    it("does not ask when nobody has registered", async () => {
      const bodies = serveSaves(anEvent({ confirmedAttendees: 0 }));
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Event details");

      await moveStart();

      await vi.waitFor(() => {
        expect(bodies).toEqual([{ startsAt: "2026-12-01T19:00:00.000Z" }]);
      });
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });

  it("shows a stream failure found in the background, without a reload", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let failing = false;
      serveEvent(
        anEvent({ streamUrl: "https://stream.example.com/live.m3u8" }),
      );
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
          HttpResponse.json(
            failing
              ? aReadiness({
                  blockers: [
                    {
                      criterion: "STREAM_REACHABLE",
                      evidence: "The last stream check failed.",
                    },
                  ],
                })
              : aReadiness({ blockers: [] }),
          ),
        ),
        http.get(`*/api/v1/events/${EVENT_ID}/stream/checks`, () =>
          HttpResponse.json({
            items: failing
              ? [
                  {
                    id: "0195f0a0-0000-7000-8000-0000000000c9",
                    url: "https://stream.example.com/live.m3u8",
                    checkedAt: "2026-11-13T09:00:30.000Z",
                    ok: false,
                    httpStatus: 404,
                    latencyMs: 80,
                    failure: "HTTP 404",
                  },
                ]
              : [],
            nextCursor: null,
          }),
        ),
        http.get(`*/api/v1/events/${EVENT_ID}/incidents`, () =>
          HttpResponse.json(
            failing
              ? [
                  {
                    id: "0195f0a0-0000-7000-8000-0000000000d1",
                    kind: "STREAM_UNREACHABLE",
                    openedAt: "2026-11-13T09:00:30.000Z",
                    resolvedAt: null,
                  },
                ]
              : [],
          ),
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openStep("Confirm the video stream");
      const card = screen.getByRole("complementary", { name: /Readiness/ });
      expect(
        await within(card).findByText("No blocking checks"),
      ).toBeInTheDocument();

      failing = true;
      await vi.advanceTimersByTimeAsync(10_000);

      expect(
        await within(card).findByText("1 blocking check"),
      ).toBeInTheDocument();
      expect(await screen.findByText(/Stream down since/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("says when the event does not exist", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}`, () =>
        HttpResponse.json(problem(404, "NOT_FOUND"), { status: 404 }),
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This event was not found.",
    );
  });

  describe("the audience (docs/04, section 3.4)", () => {
    const ATTENDEE = {
      id: "0195f0a0-0000-7000-8000-0000000000b1",
      name: "Grace Hopper",
      email: "grace@example.com",
      status: "VERIFIED" as const,
      remindersOptIn: true,
      registeredAt: "2026-11-10T09:00:00.000Z",
      verifiedAt: "2026-11-10T09:05:00.000Z",
    };

    it("says under each address whether the latest email arrived (FR-AD-7)", async () => {
      serveEvent();
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/attendees`, () =>
          HttpResponse.json({
            items: [
              {
                ...ATTENDEE,
                emailDelivery: {
                  status: "DELIVERED",
                  at: "2026-11-10T09:00:03.000Z",
                  reason: null,
                },
              },
              {
                ...ATTENDEE,
                id: "0195f0a0-0000-7000-8000-0000000000b2",
                name: "Ada Lovelace",
                email: "ada@school.example",
                status: "PENDING",
                verifiedAt: null,
                emailDelivery: {
                  status: "BOUNCED",
                  at: "2026-11-10T09:00:04.000Z",
                  reason: "SUPPRESSED",
                },
              },
              {
                ...ATTENDEE,
                id: "0195f0a0-0000-7000-8000-0000000000b3",
                name: "Alan Turing",
                email: "alan@example.com",
              },
            ],
            nextCursor: null,
          }),
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Audience");

      const audience = await screen.findByRole("region", { name: "Audience" });
      const row = async (name: string) =>
        (await within(audience).findByText(name)).closest("tr") as HTMLElement;
      expect(await row("Grace Hopper")).toHaveTextContent(
        "Email delivered to their mail server. Cannot find it? Ask them to look in their junk folder.",
      );
      expect(await row("Ada Lovelace")).toHaveTextContent(
        "Email bounced: an earlier email to this address bounced or was marked as spam, so none is sent now. Ask them to register with another address.",
      );
      // Before any email, or from an older server: nothing to say.
      expect(await row("Alan Turing")).not.toHaveTextContent(/Email/);
    });

    it("invites an address and revokes the invitation (tested before the UI rebuild restyled it)", async () => {
      serveEvent();
      let invited: { id: string; email: string; invitedAt: string }[] = [];
      const posted: unknown[] = [];
      const deleted: string[] = [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/invitations`, () =>
          HttpResponse.json(invited),
        ),
        http.post(
          `*/api/v1/events/${EVENT_ID}/invitations`,
          async ({ request }) => {
            const body = (await request.json()) as { email: string };
            posted.push(body);
            const invitation = {
              id: "0195f0a0-0000-7000-8000-0000000000c1",
              email: body.email,
              invitedAt: "2026-11-13T09:00:00.000Z",
            };
            invited = [invitation];
            return HttpResponse.json(invitation, { status: 201 });
          },
        ),
        http.delete("*/api/v1/event-invitations/:id", ({ params }) => {
          deleted.push(String(params.id));
          invited = [];
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Audience");
      const user = userEvent.setup();

      const invite = await screen.findByRole("button", { name: "Invite" });
      expect(invite).toBeDisabled();
      await user.type(
        screen.getByLabelText("Invite by email"),
        "grace@example.com",
      );
      await user.click(invite);

      const list = await screen.findByRole("list", {
        name: "Invited addresses",
      });
      expect(posted).toEqual([{ email: "grace@example.com" }]);
      expect(within(list).getByText("grace@example.com")).toBeInTheDocument();
      expect(screen.getByLabelText("Invite by email")).toHaveValue("");
      await user.click(
        within(list).getByRole("button", { name: "Revoke invitation" }),
      );
      await vi.waitFor(() => {
        expect(deleted).toEqual(["0195f0a0-0000-7000-8000-0000000000c1"]);
      });
      await vi.waitFor(() => {
        expect(
          screen.queryByRole("list", { name: "Invited addresses" }),
        ).toBeNull();
      });
    });

    it("shows more of who registered with the cursor (tested before the UI rebuild restyled it)", async () => {
      serveEvent();
      const cursors: (string | null)[] = [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/attendees`, ({ request }) => {
          const cursor = new URL(request.url).searchParams.get("cursor");
          cursors.push(cursor);
          return HttpResponse.json(
            cursor === null
              ? { items: [ATTENDEE], nextCursor: "a2" }
              : {
                  items: [
                    {
                      ...ATTENDEE,
                      id: "0195f0a0-0000-7000-8000-0000000000b4",
                      name: "Alan Turing",
                      email: "alan@example.com",
                    },
                  ],
                  nextCursor: null,
                },
          );
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Audience");

      await userEvent.click(
        await screen.findByRole("button", { name: "Show more" }),
      );

      expect(await screen.findByText("Alan Turing")).toBeInTheDocument();
      expect(screen.getByText(ATTENDEE.name)).toBeInTheDocument();
      expect(cursors).toContain("a2");
      expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    });

    it("lists who registered and revokes after the Manager confirms", async () => {
      serveEvent();
      const revoked: string[] = [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/attendees`, () =>
          HttpResponse.json({ items: [ATTENDEE], nextCursor: null }),
        ),
        http.post(
          `*/api/v1/events/${EVENT_ID}/attendees/:attendeeId/revoke`,
          ({ params }) => {
            revoked.push(String(params.attendeeId));
            return HttpResponse.json({ ...ATTENDEE, status: "REVOKED" });
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Audience");
      const user = userEvent.setup();

      const audience = await screen.findByRole("region", { name: "Audience" });
      const row = (await within(audience).findByText("Grace Hopper")).closest(
        "tr",
      );
      expect(row).toHaveTextContent("grace@example.com");
      await user.click(
        within(row as HTMLElement).getByRole("button", { name: "Revoke" }),
      );
      expect(revoked).toEqual([]);
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Revoke",
        }),
      );

      await vi.waitFor(() => {
        expect(revoked).toEqual([ATTENDEE.id]);
      });
    });

    it("shows Analysts the list without any action or invitations", async () => {
      serveEvent();
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/attendees`, () =>
          HttpResponse.json({
            items: [{ ...ATTENDEE, email: "g***@example.com" }],
            nextCursor: null,
          }),
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, ANALYST);
      await openSetting("Audience");

      const audience = await screen.findByRole("region", { name: "Audience" });
      expect(
        await within(audience).findByText("g***@example.com"),
      ).toBeInTheDocument();
      expect(
        within(audience).queryByRole("button", { name: /Revoke|Erase/ }),
      ).toBeNull();
      expect(within(audience).queryByText("Invitations")).toBeNull();
    });
  });

  describe("chat and Q&A (FR-RN-3 to FR-RN-5)", () => {
    const QUESTION = {
      id: "0195f0a0-0000-7000-8000-0000000000a1",
      body: "Will it ship on time?",
      status: "PENDING" as const,
      author: { kind: "ATTENDEE" as const, name: "Ada" },
      pinSlot: null,
      voteCount: 2,
      answer: null,

      mergedIntoId: null,

      version: 1,
      createdAt: "2026-11-15T12:00:00.000Z",
      mine: false,
      votedByMe: false,
    };
    const MESSAGE = {
      id: "0195f0a0-0000-7000-8000-0000000000b1",
      sequence: 1,
      author: { kind: "ATTENDEE" as const, name: "Ada" },
      body: "Something rude",
      deleted: false,
      createdAt: "2026-11-15T12:00:00.000Z",
    };

    function serveLive() {
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/questions`, () =>
          HttpResponse.json({ items: [QUESTION], latestSequence: 1 }),
        ),
        http.get(`*/api/v1/events/${EVENT_ID}/chat/messages`, () =>
          HttpResponse.json({
            items: [MESSAGE],
            latestSequence: 1,
            nextBefore: null,
          }),
        ),
      );
    }

    it("approves a question with its version, and follows changes made elsewhere", async () => {
      serveEvent();
      serveLive();
      const patches: { body: unknown; ifMatch: string | null }[] = [];
      server.use(
        http.patch(`*/api/v1/questions/${QUESTION.id}`, async ({ request }) => {
          patches.push({
            body: await request.json(),
            ifMatch: request.headers.get("If-Match"),
          });
          return HttpResponse.json({
            ...QUESTION,
            status: "PUBLISHED",
            version: 2,
          });
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Interaction");
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", {
          name: "Approve: Will it ship on time?",
        }),
      );

      expect(patches).toEqual([
        { body: { status: "PUBLISHED" }, ifMatch: '"1"' },
      ]);
      const list = screen.getByRole("list", { name: "Questions to moderate" });
      expect(await within(list).findByText("Published")).toBeVisible();
      FakeRealtimeConnection.last?.deliver("QUESTIONS", {
        sequence: 3,
        kind: "UPDATED",
        question: { ...QUESTION, status: "PUBLISHED", pinSlot: 1, version: 3 },
      });
      expect(await within(list).findByText("Pinned")).toBeVisible();
    });

    it("lets Analysts follow chat and Q&A, but not moderate or write", async () => {
      serveEvent();
      serveLive();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, ANALYST);
      await openSetting("Interaction");

      expect(
        await screen.findByText("Will it ship on time?"),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Approve/ })).toBeNull();
      expect(
        screen.queryByRole("button", { name: /^Delete message/ }),
      ).toBeNull();
      expect(screen.getByText(/Analysts follow the chat/)).toBeInTheDocument();
      expect(
        screen.getByRole("checkbox", { name: /wait for approval/ }),
      ).toBeDisabled();
    });

    it("turns pre-moderation on with the event's version", async () => {
      serveEvent();
      const patches: { body: unknown; ifMatch: string | null }[] = [];
      server.use(
        http.patch(`*/api/v1/events/${EVENT_ID}`, async ({ request }) => {
          patches.push({
            body: await request.json(),
            ifMatch: request.headers.get("If-Match"),
          });
          return HttpResponse.json(anEvent({ questionsPreModerated: true }));
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Interaction");
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("checkbox", { name: /wait for approval/ }),
      );

      expect(patches).toEqual([
        { body: { questionsPreModerated: true }, ifMatch: '"3"' },
      ]);
    });

    it("deletes a chat message once the Manager confirms", async () => {
      serveEvent();
      serveLive();
      const deleted: string[] = [];
      server.use(
        http.delete(
          `*/api/v1/events/${EVENT_ID}/chat/messages/${MESSAGE.id}`,
          () => {
            deleted.push(MESSAGE.id);
            return HttpResponse.json({ ...MESSAGE, body: "", deleted: true });
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Interaction");
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole("button", { name: "Delete message from Ada" }),
      );
      expect(deleted).toEqual([]);
      await user.click(screen.getByRole("button", { name: "Delete" }));

      expect(deleted).toEqual([MESSAGE.id]);
    });

    it("waits until the event is being configured", async () => {
      serveEvent(anEvent({ status: "DRAFT" }));
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Interaction");

      expect(
        await screen.findByText(/open once the event is being configured/),
      ).toBeVisible();
    });
  });

  it("keeps a part that fails to render to that part: the readiness card breaks, the runbook works", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("reportError", vi.fn());
    failing.add("readiness");
    try {
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      expect(
        await screen.findByText(
          "Something went wrong showing the readiness card.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("region", { name: "What to do now" }),
      ).toBeInTheDocument();

      await openSetting("Checklist");

      expect(
        await screen.findByText("Rehearse the opening"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/Something went wrong showing the runbook/),
      ).not.toBeInTheDocument();
    } finally {
      failing.clear();
      vi.unstubAllGlobals();
    }
  });

  describe("the steps beside the task (owner's walkthrough, December 2026)", () => {
    const stepList = () =>
      screen.findByRole("navigation", { name: "Preparation steps" });
    const STATES: Partial<Record<CurrentTaskKind, PreparationStep["state"]>> = {
      SET_ACCESS_POLICY: "TO_DO",
      CONFIRM_STREAM: "CURRENT",
    };
    /** The stream is current; who may attend is still to do. */
    const streamNow = (accessDone = false) =>
      aReadiness({
        task: {
          kind: "CONFIRM_STREAM",
          title: "Confirm the video stream",
          reason: "No stream check has succeeded in the last 5 minutes.",
          outcome: "GoLiveBoard keeps checking it by itself.",
          canAct: true,
          section: "STREAM",
          waiting: null,
        },
        steps: aReadiness().steps.map((step) => {
          if (step.kind === "MARK_READY") {
            return {
              ...step,
              needs: [
                ...(accessDone
                  ? []
                  : [
                      {
                        kind: "SET_ACCESS_POLICY" as const,
                        title: "Decide who can attend",
                      },
                    ]),
                { kind: "CONFIRM_STREAM", title: "Confirm the video stream" },
              ],
            };
          }
          const state =
            accessDone && step.kind === "SET_ACCESS_POLICY"
              ? "DONE"
              : (STATES[step.kind] ?? step.state);
          return { ...step, state };
        }),
      });

    it("opens a finished step in the editor, and comes back to the current one as it was left", async () => {
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const now = await screen.findByRole("region", { name: "What to do now" });
      await userEvent.click(
        await within(now).findByRole("radio", { name: "Invitation only" }),
      );

      await userEvent.click(
        within(await stepList()).getByRole("button", {
          name: /^Confirm the video stream/,
        }),
      );

      const stream = screen.getByRole("region", {
        name: "Confirm the video stream",
      });
      expect(
        within(stream).getByRole("heading", {
          name: "Confirm the video stream",
        }),
      ).toHaveFocus();
      const link = await within(stream).findByLabelText("Video playback link");
      expect(link).toBeVisible();
      // Done before it was opened: nothing to announce.
      expect(within(stream).queryByText(/^Done: /)).toBeNull();
      expect(
        screen.queryByRole("region", { name: "What to do now" }),
      ).toBeNull();
      await userEvent.clear(link);
      await userEvent.type(link, "https://video.example.org/live.m3u8");

      await userEvent.click(
        within(stream).getByRole("button", {
          name: "Back to the current step: Decide who can attend",
        }),
      );
      const back = screen.getByRole("region", { name: "What to do now" });
      expect(
        within(back).getByRole("heading", { name: "Decide who can attend" }),
      ).toHaveFocus();
      // What was chosen before is still there.
      expect(
        within(back).getByRole("radio", { name: "Invitation only" }),
      ).toBeChecked();
      expect(
        screen.queryByRole("region", { name: "Confirm the video stream" }),
      ).toBeNull();
      // So is what was typed in the step opened before.
      await userEvent.click(
        within(await stepList()).getByRole("button", {
          name: /^Confirm the video stream/,
        }),
      );
      expect(screen.getByLabelText("Video playback link")).toHaveValue(
        "https://video.example.org/live.m3u8",
      );
    });

    it("says in the list what a locked step needs, and leaves the current step in the editor", async () => {
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const list = await stepList();
      const ready = within(list).getByRole("button", {
        name: "Mark the event ready: to do, locked",
      });
      expect(ready).toHaveAttribute("aria-expanded", "false");
      expect(
        within(list).getByText("This needs one thing first:"),
      ).not.toBeVisible();

      await userEvent.click(ready);

      expect(ready).toHaveAttribute("aria-expanded", "true");
      expect(
        within(list).getByText("This needs one thing first:").closest("div"),
      ).toHaveTextContent("Decide who can attend (current step)");
      const now = screen.getByRole("region", { name: "What to do now" });
      expect(
        within(now).getByRole("heading", { name: "Decide who can attend" }),
      ).toBeVisible();
      // The need that is the current step goes back to it.
      await userEvent.click(
        within(list).getByRole("button", { name: "Decide who can attend" }),
      );
      expect(
        within(now).getByRole("heading", { name: "Decide who can attend" }),
      ).toHaveFocus();
    });

    it("opens what a locked step needs, and once it is done there, offers the current step", async () => {
      const readiness = streamNow();
      serveEvent(anEvent(), readiness);
      let answer = readiness;
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
          HttpResponse.json(answer),
        ),
        http.put(`*/api/v1/events/${EVENT_ID}/access-policy`, () => {
          answer = streamNow(true);
          return HttpResponse.json({
            mode: "PUBLIC",
            allowedDomains: [],
            privacyNoticeVersion: "2026-12",
            version: 1,
            updatedAt: "2026-11-13T09:00:00.000Z",
          });
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const list = await stepList();
      await userEvent.click(
        within(list).getByRole("button", { name: /^Mark the event ready/ }),
      );
      expect(
        within(list).getByText("This needs 2 things first:").closest("div"),
      ).toHaveTextContent(
        "Decide who can attendConfirm the video stream (current step)",
      );

      await userEvent.click(
        within(list).getByRole("button", { name: "Decide who can attend" }),
      );

      const access = screen.getByRole("region", {
        name: "Decide who can attend",
      });
      expect(
        within(access).getByRole("button", {
          name: "Back to the current step: Confirm the video stream",
        }),
      ).toBeVisible();
      await userEvent.click(
        await within(access).findByRole("button", {
          name: "Save registration rules",
        }),
      );
      expect(
        await within(access).findByText("Done: Decide who can attend."),
      ).toBeVisible();
      await userEvent.click(
        within(access).getByRole("button", {
          name: "Continue with the current step",
        }),
      );
      expect(
        within(
          screen.getByRole("region", { name: "What to do now" }),
        ).getByRole("heading", { name: "Confirm the video stream" }),
      ).toHaveFocus();
    });

    it("folds into one line that says where the event is, and folds again once a step is chosen", async () => {
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const fold = await screen.findByRole("button", {
        name: "Step 1 of 5: Decide who can attend",
      });
      expect(fold).toHaveAttribute("aria-expanded", "false");

      await userEvent.click(fold);
      expect(fold).toHaveAttribute("aria-expanded", "true");
      await userEvent.click(
        within(await stepList()).getByRole("button", {
          name: /^Confirm the video stream/,
        }),
      );

      expect(fold).toHaveAttribute("aria-expanded", "false");
      // A setting chosen there is named on the folded line.
      await userEvent.click(fold);
      await openSetting("Checklist");
      expect(fold).toHaveAttribute("aria-expanded", "false");
      expect(fold).toHaveAccessibleName("Event settings: Checklist");
    });

    it("puts the score above the steps and the card at every stage, with the draft's move on it", async () => {
      serveEvent(
        anEvent({
          status: "DRAFT",
          allowedTransitions: ["CONFIGURING", "CANCELLED"],
        }),
        aReadiness({
          task: {
            kind: "START_CONFIGURING",
            title: "Start preparing the event",
            reason: "A draft is not scored yet.",
            outcome: "Launch Control then hands you each step in turn.",
            canAct: true,
            section: null,
            waiting: null,
          },
          steps: aReadiness().steps.map((step) => ({
            ...step,
            state: "TO_DO" as const,
          })),
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      const now = await screen.findByRole("region", { name: "What to do now" });
      const steps = await stepList();
      const score = screen.getByRole("complementary", {
        name: "Readiness score",
      });
      // The score, then the steps, then the card.
      expect(
        score.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        steps.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // The move is the score card's, once: on a phone it is in the first view
      // with the score (the first-use recheck, December 2026).
      expect(
        within(score).getByRole("button", { name: "Start configuring" }),
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: "Start configuring" }),
      ).toHaveLength(1);
      // The card's empty form takes no room.
      expect(within(now).getByRole("group")).toBeEmptyDOMElement();
      expect(within(now).getByRole("group")).toHaveClass("empty:hidden");
    });

    it("keeps the steps once the event is live, and says what a change does now", async () => {
      serveEvent(
        anEvent({
          status: "LIVE",
          allowedTransitions: ["COMPLETED"],
          streamUrl: "https://stream.example.com/live.m3u8",
        }),
        aReadiness({
          blockers: [],
          task: {
            kind: "RUN_LIVE",
            title: "Run the event from the operations room",
            reason: "It shows the stream, the audience, chat and incidents.",
            outcome: "Complete the event here when it ends.",
            canAct: true,
            section: null,
            waiting: null,
          },
          steps: aReadiness().steps.map((step) => ({
            ...step,
            state: "DONE" as const,
            needs: [],
          })),
        }),
      );
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json([]),
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      const stream = await openStep("Confirm the video stream");
      expect(
        within(stream).getByText(
          "The event is live: attendees move to a new link within seconds.",
        ),
      ).toBeVisible();
      // What was among the settings comes with it: the recent checks.
      expect(
        within(stream).getByRole("heading", { name: "Recent checks" }),
      ).toBeVisible();
      await userEvent.click(
        within(stream).getByRole("button", {
          name: "Back to what to do now: Run the event from the operations room",
        }),
      );
      expect(
        await screen.findByRole("region", { name: "What to do now" }),
      ).toBeVisible();

      const access = await openStep("Decide who can attend");
      expect(
        within(access).getByText(/a stricter rule disconnects the attendees/),
      ).toBeVisible();
      const slate = await openStep(
        "Add the image attendees see before the start",
      );
      expect(
        within(slate).getByText(
          /attendees see this image whenever the stream is put on hold/,
        ),
      ).toBeVisible();
      // The checklist is locked: nothing to add, and nothing to waive.
      const checks = await openStep("Finish the critical checks");
      expect(
        within(checks).getByText(/so the checklist is locked/),
      ).toBeVisible();
      expect(
        await within(checks).findByText("No critical checks have been added."),
      ).toBeVisible();
      expect(
        within(checks).queryByRole("button", { name: "Add the usual checks" }),
      ).toBeNull();
    });

    it("opens a setting that is a step's form as that step, not twice in the rail", async () => {
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const settings = await screen.findByRole("navigation", {
        name: "Event settings",
      });
      // Video is a step here, so the rail lists it once, as the step.
      expect(
        within(settings).queryByRole("button", { name: "Video" }),
      ).toBeNull();
      expect(
        within(settings).getByRole("button", { name: "Checklist" }),
      ).toBeInTheDocument();

      const stream = await openStep("Confirm the video stream");
      expect(stream).toBeVisible();
      expect(
        within(stream).getByRole("heading", {
          name: "Confirm the video stream",
        }),
      ).toHaveFocus();
      // And again, every time it is asked for, after a setting.
      await userEvent.click(
        within(stream).getByRole("button", { name: /^Back to the current/ }),
      );
      expect(stream).not.toBeVisible();
      await openSetting("Checklist");
      expect(stream).not.toBeVisible();
      await openStep("Confirm the video stream");
      expect(stream).toBeVisible();
    });

    it("opens a link to such a setting as its step, and one to another setting in the editor", async () => {
      window.location.hash = "#holding-slate";
      try {
        serveEvent();
        const { unmount } = renderScreen(
          <LaunchControlPage eventId={EVENT_ID} />,
          OWNER,
        );

        expect(
          await screen.findByRole("region", {
            name: "Add the image attendees see before the start",
          }),
        ).toBeVisible();
        expect(
          screen.queryByRole("region", { name: /^Event settings/ }),
        ).toBeNull();
        unmount();

        window.location.hash = "#audience";
        serveEvent();
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
        const setting = await screen.findByRole("region", {
          name: "Event settings · Audience",
        });
        expect(
          await within(setting).findByRole("region", { name: "Audience" }),
        ).toBeInTheDocument();
        expect(
          screen.getByRole("region", { name: "What to do now", hidden: true }),
        ).not.toBeVisible();
      } finally {
        window.location.hash = "";
      }
    });
  });

  describe("the current task card", () => {
    const card = () => screen.findByRole("region", { name: "What to do now" });
    /** The readiness card, where the task's move is. */
    const scoreCard = () =>
      screen.findByRole("complementary", { name: "Readiness score" });

    it("says what to do now and why, with the section to do it in and the steps", async () => {
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      const now = await card();
      expect(
        within(now).getByText("Decide who can attend", { selector: "h3" }),
      ).toBeVisible();
      expect(
        within(now).getByText("No access policy has been set."),
      ).toBeVisible();
      // Only what the task needs: the form, not the whole section.
      expect(
        await within(now).findByRole("radio", { name: "Anyone can register" }),
      ).toBeVisible();
      expect(
        screen.queryByRole("heading", { name: "Access policy" }),
      ).toBeNull();
      // The steps are beside the card, the current one marked and shown.
      const steps = screen.getByRole("navigation", {
        name: "Preparation steps",
      });
      expect(
        within(steps)
          .getAllByRole("listitem")
          .find((item) => item.getAttribute("aria-current") === "step"),
      ).toHaveTextContent(/Decide who can attend.*: now, shown/);
      // Every other section waits in the rail's Event settings, one at a
      // time; those that are a step's form are not repeated there.
      expect(screen.queryByRole("heading", { name: "Checklist" })).toBeNull();
      await openSetting("Checklist");
      expect(
        await screen.findByRole("heading", { name: "Checklist" }),
      ).toBeVisible();
      for (const name of ["Access policy", "Stream", "Holding slate"]) {
        expect(screen.queryByRole("heading", { name })).toBeNull();
      }
      const settings = screen.getByRole("navigation", {
        name: "Event settings",
      });
      for (const name of ["Registration", "Video", "Waiting image"]) {
        expect(within(settings).queryByRole("button", { name })).toBeNull();
      }
    });

    it("hands over the critical checks, keeping a ticked one with who confirmed it (#7)", async () => {
      serveEvent(
        anEvent(),
        aReadiness({
          task: {
            kind: "FINISH_CRITICAL_TASKS",
            title: "Finish the critical checks",
            reason: "1 of 2 critical checks are open.",
            outcome: "Tick each one off as it is done.",
            canAct: true,
            section: "RUNBOOK",
            waiting: null,
          },
        }),
      );
      const patched: unknown[] = [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json([
            TASK,
            {
              ...TASK,
              id: "0195f0a0-0000-7000-8000-0000000000f2",
              title: "Book the caterers",
              isCritical: false,
              position: 2,
            },
            CONFIRMED,
          ]),
        ),
        http.patch(
          `*/api/v1/runbook-tasks/${CONFIRMED.id}`,
          async ({ request }) => {
            patched.push(await request.json());
            return HttpResponse.json({ ...CONFIRMED, status: "TODO" });
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      const now = await card();
      const checks = await within(now).findByRole("list", {
        name: "Critical checks",
      });
      expect(
        within(checks)
          .getAllByRole("listitem")
          .map((item) => item.textContent),
      ).toEqual([
        "Rehearse the opening",
        "Test the streamConfirmed by Grace Hopper, Tue, 1 Dec 2026, 16:45 GMT",
      ]);
      const ticked = within(checks).getByRole("checkbox", {
        name: "Test the stream done",
      });
      expect(ticked).toBeChecked();

      // While preparing, a tick put back costs nothing: no question.
      await user.click(ticked);
      await vi.waitFor(() => {
        expect(patched).toEqual([{ status: "TODO" }]);
      });
      expect(screen.queryByRole("alertdialog")).toBeNull();

      await user.click(
        within(now).getByRole("button", { name: "View the full checklist" }),
      );
      expect(
        await screen.findByRole("heading", { name: "Checklist" }),
      ).toBeVisible();
      expect(screen.getByText("Book the caterers")).toBeVisible();
    });

    it("asks before reopening a critical check of an event that is ready (#7)", async () => {
      serveEvent(anEvent({ status: "READY" }), aReadiness({ steps: [] }));
      const patched: unknown[] = [];
      const ORDINARY = {
        ...CONFIRMED,
        id: "0195f0a0-0000-7000-8000-0000000000f4",
        title: "Book the caterers",
        isCritical: false,
        position: 4,
      };
      const ordinary: unknown[] = [];
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json([CONFIRMED, ORDINARY]),
        ),
        http.patch(
          `*/api/v1/runbook-tasks/${ORDINARY.id}`,
          async ({ request }) => {
            ordinary.push(await request.json());
            return HttpResponse.json({ ...ORDINARY, status: "TODO" });
          },
        ),
        http.patch(
          `*/api/v1/runbook-tasks/${CONFIRMED.id}`,
          async ({ request }) => {
            patched.push(await request.json());
            return HttpResponse.json({ ...CONFIRMED, status: "TODO" });
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();
      await openSetting("Checklist");
      const tick = await screen.findByRole("checkbox", {
        name: "Test the stream done",
      });

      await user.click(tick);
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent("Reopen “Test the stream”?");
      expect(dialog).toHaveTextContent(/cannot go live/);
      await user.click(
        within(dialog).getByRole("button", { name: "Keep it ticked" }),
      );
      expect(patched).toEqual([]);
      expect(tick).toBeChecked();

      await user.click(tick);
      await user.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Reopen",
        }),
      );
      await vi.waitFor(() => {
        expect(patched).toEqual([{ status: "TODO" }]);
      });

      // An ordinary check blocks nothing: no question.
      await user.click(
        screen.getByRole("checkbox", { name: "Book the caterers done" }),
      );
      await vi.waitFor(() => {
        expect(ordinary).toEqual([{ status: "TODO" }]);
      });
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    it("keeps the checklist as it was once the event has gone live (#7)", async () => {
      serveEvent(
        anEvent({ status: "LIVE", allowedTransitions: ["COMPLETED"] }),
        aReadiness({ steps: [] }),
      );
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json([TASK, CONFIRMED]),
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      await openSetting("Checklist");

      expect(
        await screen.findByText(/this is what was confirmed before it/),
      ).toBeVisible();
      expect(
        screen.getByRole("checkbox", { name: "Rehearse the opening done" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("checkbox", { name: "Test the stream done" }),
      ).toBeDisabled();
      expect(screen.queryByLabelText("New check")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Edit Rehearse the opening" }),
      ).toBeNull();
    });

    it("keeps what was typed when the event moves on elsewhere, until the user lets it go", async () => {
      serveEvent();
      let current = aReadiness();
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
          HttpResponse.json(current),
        ),
        http.patch(`*/api/v1/runbook-tasks/${TASK.id}`, () => {
          // Meanwhile, a colleague set the access policy.
          current = aReadiness({
            task: {
              kind: "CONFIRM_STREAM",
              title: "Confirm the video stream",
              reason: "",
              outcome: "",
              canAct: true,
              section: "STREAM",
              waiting: null,
            },
          });
          return HttpResponse.json({ ...TASK, status: "DONE", version: 5 });
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      const now = await card();
      await user.click(
        await within(now).findByRole("radio", {
          name: "Only these email domains",
        }),
      );
      const draft = within(now).getByLabelText("Allowed email domains");
      await user.type(draft, "northwind.example");
      await openSetting("Checklist");
      await user.click(
        await screen.findByRole("checkbox", {
          name: "Rehearse the opening done",
        }),
      );
      // Hidden while the checklist was open, the card kept what was typed.
      await user.click(
        screen.getByRole("button", { name: "Back to what to do now" }),
      );

      expect(
        await within(now).findByText(
          /the next task is now .Confirm the video stream/,
        ),
      ).toBeVisible();
      expect(
        within(now).getByRole("heading", { name: "Decide who can attend" }),
      ).toBeVisible();
      expect(draft).toHaveValue("northwind.example");
      expect(draft).toBeDisabled();
      await user.click(
        within(now).getByRole("button", {
          name: "Discard it and show the latest",
        }),
      );
      expect(
        await within(now).findByRole("heading", {
          name: "Confirm the video stream",
        }),
      ).toBeVisible();
    });

    it("leaves live chat and Q&A to the operations room (the owner's walkthrough, December 2026)", async () => {
      serveEvent(
        anEvent({ status: "LIVE", allowedTransitions: ["COMPLETED"] }),
        aReadiness({
          steps: [],
          task: {
            kind: "RUN_LIVE",
            title: "Run the event from the operations room",
            reason: "",
            outcome: "",
            canAct: true,
            section: null,
            waiting: null,
          },
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      expect(
        await screen.findByRole("link", { name: "Open the operations room" }),
      ).toHaveAttribute("href", `/events/${EVENT_ID}/live`);
      expect(
        screen.queryByText("Chat and Q&A", { selector: "summary" }),
      ).toBeNull();
      expect(loadDocument).not.toHaveBeenCalled();

      // Looked for among the settings, they are there too.
      expect(
        within(
          screen.getByRole("navigation", { name: "Event settings" }),
        ).getByRole("link", { name: "Interaction" }),
      ).toHaveAttribute("href", `/events/${EVENT_ID}/live`);
      expect(
        screen.queryByRole("heading", { name: "Chat and Q&A" }),
      ).toBeNull();
    });

    it("says, before completing, that the stream keeps running at the provider, and where to stop it (#11)", async () => {
      serveEvent(
        anEvent({
          status: "LIVE",
          streamUrl: "https://stream.mux.com/abc123.m3u8",
          allowedTransitions: ["COMPLETED"],
        }),
        aReadiness({
          steps: [],
          task: {
            kind: "COMPLETE_EVENT",
            title: "Complete the event",
            reason: "It ended at 18:00.",
            outcome: "Its report is ready.",
            canAct: true,
            section: null,
            waiting: null,
          },
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      await user.click(
        within(await scoreCard()).getByRole("button", {
          name: "Complete event",
        }),
      );

      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(
        "Your encoder keeps sending the stream to Mux, which may keep billing for it, until you stop it there.",
      );
      expect(
        within(dialog).getByRole("link", { name: /Stop the stream at Mux/ }),
      ).toHaveAttribute("href", "https://dashboard.mux.com");
    });

    it("says the same of the backup stream, with where to stop it there (FR-ST-5)", async () => {
      serveEvent(
        anEvent({
          status: "LIVE",
          streamUrl: "https://stream.mux.com/abc123.m3u8",
          backupStreamUrl:
            "https://customer-ab12.cloudflarestream.com/xyz/manifest/video.m3u8",
          allowedTransitions: ["COMPLETED"],
        }),
        aReadiness({
          steps: [],
          task: {
            kind: "COMPLETE_EVENT",
            title: "Complete the event",
            reason: "It ended at 18:00.",
            outcome: "Its report is ready.",
            canAct: true,
            section: null,
            waiting: null,
          },
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      await user.click(
        within(await scoreCard()).getByRole("button", {
          name: "Complete event",
        }),
      );

      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(
        "So does the backup stream's encoder, to Cloudflare Stream.",
      );
      expect(
        within(dialog).getByRole("link", {
          name: /Stop the backup stream at Cloudflare Stream/,
        }),
      ).toHaveAttribute(
        "href",
        "https://dash.cloudflare.com/?to=/:account/stream",
      );
      expect(
        within(dialog).getByRole("link", { name: /Stop the stream at Mux/ }),
      ).toHaveAttribute("href", "https://dashboard.mux.com");
    });

    it("sends a link to live chat and Q&A to the operations room", async () => {
      window.location.hash = "#live-interaction";
      try {
        serveEvent(anEvent({ status: "LIVE" }));
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

        await vi.waitFor(() => {
          expect(loadDocument).toHaveBeenCalledWith(
            `/events/${EVENT_ID}/live`,
            { replace: true },
          );
        });
      } finally {
        window.location.hash = "";
      }
    });

    it("offers the move that does the task once, in the card", async () => {
      serveEvent(
        anEvent(),
        aReadiness({
          blockers: [],
          task: {
            kind: "MARK_READY",
            title: "Mark the event ready",
            reason: "Every check passes.",
            outcome: "Your team sees the event is ready.",
            canAct: true,
            section: null,
            waiting: null,
          },
        }),
      );
      const moves: unknown[] = [];
      server.use(
        http.post(
          `*/api/v1/events/${EVENT_ID}/transitions`,
          async ({ request }) => {
            moves.push(await request.json());
            return HttpResponse.json(anEvent({ status: "READY" }));
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      await card();
      await user.click(
        within(await scoreCard()).getByRole("button", { name: "Mark ready" }),
      );

      expect(
        screen.getAllByRole("button", { name: "Mark ready" }),
      ).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: "More actions" }),
      ).toBeVisible();
      await vi.waitFor(() => {
        expect(moves).toEqual([{ to: "READY" }]);
      });
      expect(router.push).not.toHaveBeenCalled();
      expect(loadDocument).not.toHaveBeenCalled();
    });

    it("shows an Analyst the task, who owns it, and the task in words to send", async () => {
      serveEvent(
        anEvent({ owner: { userId: GRACE_ID, name: "Grace Hopper" } }),
        aReadiness({
          task: { ...aReadiness().task, kind: "MARK_READY", canAct: false },
        }),
      );
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
      });
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, ANALYST);

      const now = await card();
      expect(
        within(now).getByText(
          /for a Manager or Owner of the workspace to do\. Grace Hopper owns this event\./,
        ),
      ).toBeVisible();
      expect(screen.queryByRole("button", { name: "Mark ready" })).toBeNull();
      await userEvent.click(
        within(now).getByRole("button", { name: "Copy the task to send" }),
      );
      expect(writeText).toHaveBeenCalledWith(
        expect.stringMatching(
          /^Product launch: Decide who can attend\. No access policy has been set\. http/,
        ),
      );
    });

    it("offers the usual critical checks, or a confirmation that none are needed", async () => {
      serveEvent(
        anEvent(),
        aReadiness({
          task: {
            kind: "FINISH_CRITICAL_TASKS",
            title: "Finish the critical checks",
            reason: "No critical checks have been added.",
            outcome: "Tick each one off as it is done.",
            canAct: true,
            section: "RUNBOOK",
            waiting: null,
          },
        }),
      );
      const created: unknown[] = [];
      let waived = 0;
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/runbook-tasks`, () =>
          HttpResponse.json([{ ...TASK, isCritical: false }]),
        ),
        http.post(
          `*/api/v1/events/${EVENT_ID}/runbook-tasks`,
          async ({ request }) => {
            created.push(await request.json());
            return HttpResponse.json(TASK, { status: 201 });
          },
        ),
        http.post(`*/api/v1/events/${EVENT_ID}/critical-checks-waiver`, () => {
          waived += 1;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      const now = await card();
      expect(
        await within(now).findByText(/Add the usual ones, then edit them/),
      ).toBeVisible();
      await user.click(
        within(now).getByRole("button", { name: "Add the usual checks" }),
      );
      await vi.waitFor(() => {
        expect(created).toEqual([
          { title: "Test the speakers' microphones", isCritical: true },
          { title: "Rehearse the opening", isCritical: true },
          { title: "Confirm every speaker has joined", isCritical: true },
        ]);
      });
      await user.click(
        within(now).getByRole("button", {
          name: "This event needs no critical checks",
        }),
      );
      await vi.waitFor(() => {
        expect(waived).toBe(1);
      });
    });

    it("leads a live event to the operations room", async () => {
      serveEvent(
        anEvent({ status: "LIVE", allowedTransitions: ["COMPLETED"] }),
        aReadiness({
          task: {
            kind: "RUN_LIVE",
            title: "Run the event from the operations room",
            reason: "It shows the stream, the audience, chat and incidents.",
            outcome: "Complete the event here when it ends.",
            canAct: true,
            section: null,
            waiting: null,
          },
          steps: [],
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      const now = await card();
      expect(
        within(await scoreCard()).getByRole("link", {
          name: "Open the operations room",
        }),
      ).toHaveAttribute("href", `/events/${EVENT_ID}/live`);
      expect(within(now).queryByRole("list")).toBeNull();
    });

    it("offers no step forward that the task does not ask for", async () => {
      // Blockers are left: marking ready would be refused.
      serveEvent();
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      await card();
      await user.click(screen.getByRole("button", { name: "More actions" }));

      const others = screen.getByRole("group", {
        name: "Other changes of status",
      });
      expect(
        within(others)
          .getAllByRole("button")
          .map((button) => button.textContent),
      ).toEqual(["Cancel event"]);
      expect(screen.queryByRole("button", { name: "Mark ready" })).toBeNull();
    });

    it("lets a ready event go live early only as a confirmed exception", async () => {
      serveEvent(
        anEvent({
          status: "READY",
          allowedTransitions: ["LIVE", "CONFIGURING", "CANCELLED"],
        }),
        aReadiness({
          blockers: [],
          steps: [],
          task: {
            kind: "WAIT_FOR_START",
            title: "Ready: nothing to do until an hour before the start",
            reason: "Stream checks begin an hour before the event.",
            outcome: "Come back then to go live when the stream starts.",
            canAct: true,
            section: null,
            waiting: null,
          },
        }),
      );
      const moves: unknown[] = [];
      server.use(
        http.post(
          `*/api/v1/events/${EVENT_ID}/transitions`,
          async ({ request }) => {
            moves.push(await request.json());
            return HttpResponse.json(anEvent({ status: "LIVE" }));
          },
        ),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
      const user = userEvent.setup();

      const now = await card();
      expect(within(now).queryByRole("button")).toBeNull();
      expect(screen.queryByRole("button", { name: "Go live" })).toBeNull();
      await user.click(screen.getByRole("button", { name: "More actions" }));
      await user.click(screen.getByRole("button", { name: "Go live early" }));
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(/before the advertised start time/);
      expect(moves).toEqual([]);
      await user.click(
        within(dialog).getByRole("button", { name: "Go live early" }),
      );

      await vi.waitFor(() => {
        expect(moves).toEqual([{ to: "LIVE" }]);
      });
      // Live, the event is run from its operations room, loaded as a
      // document so its policy lets the stream play.
      await vi.waitFor(() => {
        expect(loadDocument).toHaveBeenCalledWith(`/events/${EVENT_ID}/live`, {
          replace: false,
        });
      });
    });

    describe("a ready event days ahead (the first-use report, December 2026)", () => {
      const WAIT = {
        kind: "WAIT_FOR_START",
        title: "Ready: nothing to do until an hour before the start",
        reason: "Stream checks begin an hour before the event.",
        outcome: "Come back then to go live when the stream starts.",
        canAct: true,
        section: null,
        waiting: null,
      } as const;
      const STALE = {
        criterion: "STREAM_REACHABLE",
        evidence:
          "The last successful stream check was 2 days ago; it must be less than 5 minutes old.",
      } as const;
      const DEMO = {
        ...OWNER,
        activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
      };
      const ready = () =>
        anEvent({
          status: "READY",
          allowedTransitions: ["LIVE", "CONFIGURING", "CANCELLED"],
        });

      it("says it does not go live by itself, and offers no going live now outside the demo", async () => {
        serveEvent(
          ready(),
          aReadiness({ blockers: [], steps: [], task: WAIT }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

        const now = await card();
        expect(now).toHaveTextContent("It does not go live by itself");
        expect(
          within(now).getByRole("heading", { name: WAIT.title }),
        ).toBeInTheDocument();
        expect(now).toHaveTextContent(/Return \w{3}, \d+ \w{3} \d{4}/);
        expect(
          within(await scoreCard()).queryByRole("button", {
            name: "Go live now",
          }),
        ).toBeNull();
      });

      it("gives a demo visitor one instruction: going live now, with no time to come back", async () => {
        serveEvent(
          ready(),
          aReadiness({ blockers: [], steps: [], task: WAIT }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, DEMO);

        const now = await card();
        expect(
          within(now).getByRole("heading", { name: "Ready to try going live" }),
        ).toBeInTheDocument();
        expect(within(now).queryByText(WAIT.title)).toBeNull();
        expect(now).not.toHaveTextContent("Return");
        // One instruction, one button: on the readiness card, the move.
        expect(within(now).queryAllByRole("button")).toEqual([]);
        expect(
          within(await scoreCard()).getByRole("button", {
            name: "Go live now",
          }),
        ).toBeInTheDocument();
        expect(
          screen.getAllByRole("button", { name: "Go live now" }),
        ).toHaveLength(1);
      });

      it("lets a demo visitor go live now, checking a stale stream first", async () => {
        let readiness = aReadiness({
          blockers: [STALE],
          steps: [],
          task: WAIT,
        });
        serveEvent(ready(), readiness);
        const calls: string[] = [];
        server.use(
          http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
            HttpResponse.json(readiness),
          ),
          http.post(`*/api/v1/events/${EVENT_ID}/stream/checks`, () => {
            calls.push("check");
            readiness = aReadiness({
              blockers: [STALE],
              steps: [],
              task: {
                ...WAIT,
                waiting: {
                  what: "Checking the stream",
                  since: "2026-11-13T09:00:00.000Z",
                  stuck: false,
                },
              },
            });
            return new HttpResponse(null, { status: 202 });
          }),
          http.post(
            `*/api/v1/events/${EVENT_ID}/transitions`,
            async ({ request }) => {
              calls.push(
                `move ${((await request.json()) as { to: string }).to}`,
              );
              return HttpResponse.json(anEvent({ status: "LIVE" }));
            },
          ),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, DEMO);
        const user = userEvent.setup();

        const now = await card();
        expect(now).toHaveTextContent("This is the demo");
        await user.click(
          within(await scoreCard()).getByRole("button", {
            name: "Go live now",
          }),
        );
        const dialog = await screen.findByRole("alertdialog");
        expect(dialog).toHaveTextContent(/Other visitors share this demo/);
        await user.click(
          within(dialog).getByRole("button", { name: "Go live now" }),
        );

        // The stream first: going live waits for its check.
        await vi.waitFor(() => {
          expect(calls).toEqual(["check"]);
        });
        expect(
          await within(now).findByText(/Checking the stream/),
        ).toBeVisible();
        // While the check runs, nothing goes live.
        expect(calls).toEqual(["check"]);
        readiness = aReadiness({ blockers: [], steps: [], task: WAIT });
        await vi.waitFor(
          () => {
            expect(calls).toEqual(["check", "move LIVE"]);
          },
          { timeout: 5000 },
        );
      });

      it("goes nowhere when the check it asks for fails, even once the stream is fixed later", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
          let readiness = aReadiness({
            blockers: [STALE],
            steps: [],
            task: WAIT,
          });
          serveEvent(ready(), readiness);
          const calls: string[] = [];
          server.use(
            http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
              HttpResponse.json(readiness),
            ),
            http.post(`*/api/v1/events/${EVENT_ID}/stream/checks`, () => {
              calls.push("check");
              // The check fails: the stream comes first again.
              readiness = aReadiness({
                blockers: [
                  {
                    criterion: "STREAM_REACHABLE",
                    evidence:
                      "The last stream check failed just now (HTTP 404).",
                  },
                ],
                steps: [],
                task: {
                  kind: "CONFIRM_STREAM",
                  title: "Confirm the video stream",
                  reason: "Going live is refused until this is fixed.",
                  outcome: "",
                  canAct: true,
                  section: "STREAM",
                  waiting: null,
                },
              });
              return new HttpResponse(null, { status: 202 });
            }),
            http.post(`*/api/v1/events/${EVENT_ID}/transitions`, () => {
              calls.push("move");
              return HttpResponse.json(anEvent({ status: "LIVE" }));
            }),
          );
          renderScreen(<LaunchControlPage eventId={EVENT_ID} />, DEMO);
          const user = userEvent.setup({
            advanceTimers: (ms) => vi.advanceTimersByTime(ms),
          });

          await user.click(
            within(await scoreCard()).getByRole("button", {
              name: "Go live now",
            }),
          );
          await user.click(
            within(await screen.findByRole("alertdialog")).getByRole("button", {
              name: "Go live now",
            }),
          );
          expect(
            await within(await card()).findByText("Confirm the video stream", {
              selector: "h3",
            }),
          ).toBeVisible();

          // Fixed and checked later: being ready again goes nowhere by itself.
          readiness = aReadiness({ blockers: [], steps: [], task: WAIT });
          await vi.advanceTimersByTimeAsync(11_000);
          expect(
            await within(await card()).findByText("Ready to try going live", {
              selector: "h3",
            }),
          ).toBeVisible();
          expect(calls).toEqual(["check"]);
        } finally {
          vi.useRealTimers();
        }
      });
    });

    it("says what would still raise the score once only improvements are left", async () => {
      serveEvent(
        anEvent(),
        aReadiness({
          blockers: [],
          task: MARK_READY,
          nextActions: [
            {
              criterion: "OWNER_AND_DESCRIPTION",
              action: "Assign an owner.",
              gain: 5,
              unblocks: false,
              section: "DETAILS",
            },
          ],
        }),
      );
      renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

      const now = await card();
      expect(
        within(now).getByRole("heading", { name: "Optional, now or later" }),
      ).toBeVisible();
      const link = within(now).getByRole("link", { name: "Assign an owner." });
      expect(link).toHaveAttribute("href", "#details");
      // It opens that setting in the editor.
      await userEvent.click(link);
      expect(
        await screen.findByRole("heading", { name: "Details" }),
      ).toBeVisible();
    });

    describe("after a step, and while the system works on one", () => {
      const STREAM_TASK = {
        kind: "CONFIRM_STREAM",
        title: "Confirm the video stream",
        reason: "No stream check has succeeded in the last 5 minutes.",
        outcome: "GoLiveBoard keeps checking it by itself.",
        canAct: true,
        section: "STREAM",
        waiting: null,
      } as const;
      const AFTER_ACCESS: Partial<
        Record<CurrentTaskKind, PreparationStep["state"]>
      > = { SET_ACCESS_POLICY: "DONE", CONFIRM_STREAM: "CURRENT" };
      const afterAccess = () =>
        aReadiness({
          score: 55,
          task: STREAM_TASK,
          steps: aReadiness().steps.map((step) => ({
            ...step,
            state: AFTER_ACCESS[step.kind] ?? step.state,
          })),
        });

      /** Readiness as the API answers it now; tests change it as they go. */
      function serveReadiness(first: Readiness) {
        let current = first;
        server.use(
          http.get(`*/api/v1/events/${EVENT_ID}/readiness`, () =>
            HttpResponse.json(current),
          ),
        );
        return (next: Readiness) => {
          current = next;
        };
      }

      it("moves focus to the next task after the move made on the readiness card", async () => {
        serveEvent(
          anEvent({
            status: "DRAFT",
            allowedTransitions: ["CONFIGURING", "CANCELLED"],
          }),
        );
        const answer = serveReadiness(
          aReadiness({
            task: {
              kind: "START_CONFIGURING",
              title: "Start preparing the event",
              reason: "A draft is not scored yet.",
              outcome: "Launch Control then hands you each step in turn.",
              canAct: true,
              section: null,
              waiting: null,
            },
          }),
        );
        server.use(
          http.post(`*/api/v1/events/${EVENT_ID}/transitions`, () => {
            answer(aReadiness());
            return HttpResponse.json(anEvent());
          }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
        const user = userEvent.setup();

        // The move is on the readiness card, outside the task card; the
        // next task still takes the focus, as when the move was in it.
        await user.click(
          within(await scoreCard()).getByRole("button", {
            name: "Start configuring",
          }),
        );

        const next = await within(await card()).findByRole("heading", {
          name: "Decide who can attend",
        });
        await vi.waitFor(() => {
          expect(next).toHaveFocus();
        });
      });

      it("says what the finished step did, and moves focus to the next one", async () => {
        serveEvent();
        const answer = serveReadiness(aReadiness());
        server.use(
          http.put(`*/api/v1/events/${EVENT_ID}/access-policy`, () => {
            answer(afterAccess());
            return HttpResponse.json({
              mode: "PUBLIC",
              allowedDomains: [],
              privacyNoticeVersion: "2026-12",
              version: 1,
              updatedAt: "2026-11-13T09:00:00.000Z",
            });
          }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
        const user = userEvent.setup();

        // The notice version has a default: choosing who can attend is enough.
        const now = await card();
        await user.click(
          await within(now).findByRole("button", {
            name: "Save registration rules",
          }),
        );

        const next = await within(now).findByRole("heading", {
          name: "Confirm the video stream",
        });
        expect(
          within(now).getByText(
            "Done: Decide who can attend. Readiness 35 → 55.",
          ),
        ).toBeVisible();
        await vi.waitFor(() => {
          expect(next).toHaveFocus();
        });
      });

      it("leaves focus where it is when the task changes while the user works elsewhere", async () => {
        serveEvent();
        const answer = serveReadiness(aReadiness());
        server.use(
          http.patch(`*/api/v1/runbook-tasks/${TASK.id}`, () => {
            answer(afterAccess());
            return HttpResponse.json({ ...TASK, status: "DONE", version: 5 });
          }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
        await openSetting("Checklist");
        const user = userEvent.setup();

        const done = await screen.findByRole("checkbox", {
          name: "Rehearse the opening done",
        });
        await user.click(done);

        // Behind the open checklist, the card has moved on.
        const now = await screen.findByRole("region", {
          name: "What to do now",
          hidden: true,
        });
        const next = await within(now).findByRole("heading", {
          name: "Confirm the video stream",
          hidden: true,
        });
        // The box is disabled while it saves, which drops focus to the page;
        // that is no reason to pull the user into the card.
        expect(next).not.toHaveFocus();
        expect(
          document.activeElement === done ||
            document.activeElement === document.body,
        ).toBe(true);
      });

      it("does not call a task done when it changed for another reason", async () => {
        // A ready event whose stream check went stale: back to the stream.
        serveEvent(anEvent({ status: "READY", allowedTransitions: ["LIVE"] }));
        const answer = serveReadiness(
          aReadiness({
            blockers: [],
            steps: [],
            task: {
              kind: "WAIT_FOR_START",
              title: "Ready: nothing to do until an hour before the start",
              reason: "",
              outcome: "",
              canAct: true,
              section: null,
              waiting: null,
            },
          }),
        );
        server.use(
          http.patch(`*/api/v1/runbook-tasks/${TASK.id}`, () => {
            answer(aReadiness({ steps: [], task: STREAM_TASK }));
            return HttpResponse.json({ ...TASK, status: "DONE", version: 5 });
          }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
        await openSetting("Checklist");
        const user = userEvent.setup();

        await user.click(
          await screen.findByRole("checkbox", {
            name: "Rehearse the opening done",
          }),
        );

        const now = await screen.findByRole("region", {
          name: "What to do now",
          hidden: true,
        });
        await within(now).findByRole("heading", {
          name: "Confirm the video stream",
          hidden: true,
        });
        expect(within(now).queryByText(/^Done:/)).toBeNull();
      });

      it("says the stream is being checked, and does not queue another check meanwhile", async () => {
        serveEvent(
          anEvent({ streamUrl: "https://stream.example.com/live.m3u8" }),
          aReadiness({
            task: {
              ...STREAM_TASK,
              waiting: {
                what: "Checking the stream",
                since: "2026-11-13T08:59:50.000Z",
                stuck: false,
              },
            },
          }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

        const now = await card();
        expect(within(now).getByRole("status")).toHaveTextContent(
          /Checking the stream… This usually takes under half a minute/,
        );
        expect(
          await within(now).findByRole("button", { name: "Checking…" }),
        ).toBeDisabled();
      });

      it("says so when a check is stuck, and lets the user ask again", async () => {
        serveEvent(
          anEvent({ streamUrl: "https://stream.example.com/live.m3u8" }),
          aReadiness({
            task: {
              ...STREAM_TASK,
              waiting: {
                what: "Checking the stream",
                since: "2026-11-13T08:57:00.000Z",
                stuck: true,
              },
            },
          }),
        );
        renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

        const now = await card();
        expect(within(now).getByRole("status")).toHaveTextContent(
          /taking longer than it should/,
        );
        expect(
          await within(now).findByRole("button", { name: "Check now" }),
        ).toBeEnabled();
      });
    });
  });
});

describe("a backup stream (FR-ST-5)", () => {
  it("saves the backup link with the main one, and takes it away once emptied", async () => {
    const main = "https://stream.example.com/live.m3u8";
    let event = anEvent({ streamUrl: main, backupStreamUrl: null });
    serveEvent(event);
    const puts: unknown[] = [];
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}`, () => HttpResponse.json(event)),
      http.put(`*/api/v1/events/${EVENT_ID}/stream`, async ({ request }) => {
        const body = (await request.json()) as {
          url: string;
          backupUrl?: string | null;
        };
        puts.push(body);
        event = anEvent({
          streamUrl: body.url,
          backupStreamUrl: body.backupUrl ?? null,
          version: 4,
        });
        return HttpResponse.json(event);
      }),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);
    await openStep("Confirm the video stream");
    const backup = await screen.findByLabelText(
      "Backup playback link (optional)",
    );
    const save = () =>
      userEvent.click(
        screen.getByRole("button", { name: "Save and check link" }),
      );

    await userEvent.type(backup, "https://backup.example.com/live.m3u8");
    await save();
    await vi.waitFor(() => {
      expect(puts).toEqual([
        { url: main, backupUrl: "https://backup.example.com/live.m3u8" },
      ]);
    });

    await userEvent.clear(backup);
    await save();
    await vi.waitFor(() => {
      expect(puts.at(-1)).toEqual({ url: main, backupUrl: null });
    });
  });
});

describe("sharing the attendees' link (the owner's newcomer test, 8 December 2026)", () => {
  const RUN_LIVE = aReadiness({
    steps: [],
    task: {
      kind: "RUN_LIVE",
      title: "Run the event from the operations room",
      reason: "",
      outcome: "",
      canAct: true,
      section: null,
      waiting: null,
    },
  });

  it("gives the link in full once the event is live, one click from the clipboard", async () => {
    serveEvent(
      anEvent({ status: "LIVE", allowedTransitions: ["COMPLETED"] }),
      RUN_LIVE,
    );
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

    const share = await screen.findByRole("region", {
      name: "Share with attendees",
    });
    // Under the card, so that the card and the steps keep their place.
    const now = screen.getByRole("region", { name: "What to do now" });
    expect(share.parentElement).toBe(now.parentElement?.parentElement);
    expect(
      now.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const link = `${window.location.origin}/e/${anEvent().slug}`;
    expect(
      within(share).getByRole("textbox", { name: "The attendees' link" }),
    ).toHaveValue(link);
    expect(share).toHaveTextContent(
      "Attendees open it, register with their name and email, confirm the email we send them, then watch.",
    );
    await userEvent.click(
      within(share).getByRole("button", { name: "Copy link" }),
    );
    expect(writeText).toHaveBeenCalledWith(link);
  });

  it("says who can register, and where to invite them", async () => {
    serveEvent(anEvent({ status: "READY" }), aReadiness({ steps: [] }));
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/access-policy`, () =>
        HttpResponse.json({
          mode: "INVITE_ONLY",
          allowedDomains: [],
          privacyNoticeVersion: "2026-11",
          version: 1,
          updatedAt: "2026-12-01T12:00:00.000Z",
        }),
      ),
    );
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

    const share = await screen.findByRole("region", {
      name: "Share with attendees",
    });
    expect(
      await within(share).findByText(/Only invited addresses can register/),
    ).toBeVisible();
    await userEvent.click(
      within(share).getByRole("button", { name: "Audience" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Audience" }),
    ).toBeVisible();
  });

  it("is not offered before the event is ready", async () => {
    serveEvent();
    renderScreen(<LaunchControlPage eventId={EVENT_ID} />, OWNER);

    await screen.findByRole("region", { name: "What to do now" });
    expect(
      screen.queryByRole("region", { name: "Share with attendees" }),
    ).toBeNull();
  });
});
