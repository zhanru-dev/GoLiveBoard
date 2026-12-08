import type { EventReport } from "@goliveboard/contracts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { problem } from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { ReportPage } from "./report-page";
import { AFTER_END_POLL_MS } from "./stream-after-end";

const EVENT_ID = "0195f0a0-0000-7000-8000-0000000000e0";

const REPORT: EventReport = {
  event: {
    id: EVENT_ID,
    slug: "launch-ab12",
    title: "Launch",
    status: "COMPLETED",
    startsAt: "2026-12-01T17:00:00.000Z",
    endsAt: "2026-12-01T17:03:00.000Z",
    timeZone: "Europe/London",
    expectedAttendance: null,
  },
  generatedAt: "2026-12-01T17:03:05.000Z",
  funnel: { registered: 5, verified: 4, attended: 3 },
  audience: {
    peak: 3,
    average: 2.3,
    series: [
      {
        minute: "2026-12-01T17:00:00.000Z",
        viewers: 3,
        messages: 2,
        incident: false,
      },
      {
        minute: "2026-12-01T17:01:00.000Z",
        viewers: 2,
        messages: 0,
        incident: true,
      },
      {
        minute: "2026-12-01T17:02:00.000Z",
        viewers: 2,
        messages: 1,
        incident: false,
      },
    ],
  },
  incidents: [
    {
      id: "0195f0a0-0000-7000-8000-0000000000e1",
      kind: "STREAM_UNREACHABLE",
      openedAt: "2026-12-01T17:01:10.000Z",
      resolvedAt: "2026-12-01T17:01:50.000Z",
    },
  ],
  backupPeriods: [],
  questions: { asked: 4, answered: 1 },
  chat: { messages: 3 },
  polls: [
    {
      id: "0195f0a0-0000-7000-8000-0000000000f1",
      question: "Which demo next?",
      totalVotes: 4,
      options: [
        { label: "Dashboards", votes: 3 },
        { label: "Webhooks", votes: 1 },
      ],
    },
  ],
};

function figure(section: string, term: string) {
  const region = screen.getByRole("heading", { name: section }).parentElement;
  const label = within(region ?? document.body).getByText(term);
  return label.nextElementSibling?.textContent;
}

describe("ReportPage", () => {
  it("lists the closed polls with their answers", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json(REPORT),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    const polls = await screen.findByRole("region", { name: "Polls" });
    expect(within(polls).getByText("Which demo next?")).toBeVisible();
    expect(
      within(polls).getByText("Dashboards").closest("li"),
    ).toHaveTextContent("Dashboards3 (75%)");
    expect(within(polls).getByText("4 answers")).toBeVisible();
  });

  it("shows the funnel, the audience, the interaction and the incidents", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json(REPORT),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    expect(
      await screen.findByRole("heading", { name: "Report: Launch" }),
    ).toBeInTheDocument();
    expect(figure("Registration", "Registered")).toBe("5");
    expect(figure("Registration", "Confirmed their address")).toBe("4(80%)");
    expect(figure("Registration", "Attended")).toBe("3(60%)");
    // No expected attendance was set: nothing to compare with.
    expect(screen.queryByText(/expected/)).toBeNull();
    expect(figure("Audience", "Peak")).toBe("3");
    expect(figure("Audience", "Average")).toBe("2.3");
    expect(figure("Interaction", "Questions answered")).toBe("1(25%)");
    expect(figure("Interaction", "Chat messages")).toBe("3");
    expect(
      screen.getByRole("img", {
        name: "Viewers per minute, with incidents shaded",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("incident-minute")).toHaveLength(1);
    expect(
      screen.getByText("Stream down from 17:01 to 17:01"),
    ).toBeInTheDocument();
  });

  it("says when attendees watched the backup stream, beside the incidents, in order (FR-ST-5)", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json({
          ...REPORT,
          backupPeriods: [
            {
              from: "2026-12-01T17:02:00.000Z",
              to: "2026-12-01T17:02:40.000Z",
              automatic: false,
            },
            {
              from: "2026-12-01T17:00:40.000Z",
              to: "2026-12-01T17:01:55.000Z",
              automatic: true,
            },
          ],
        }),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    const heading = await screen.findByRole("heading", { name: "Incidents" });
    const lines = within(heading.parentElement ?? document.body).getAllByRole(
      "listitem",
    );
    expect(lines.map((line) => line.textContent)).toEqual([
      "Attendees watched the backup stream from 17:00 to 17:01 (moved automatically)",
      "Stream down from 17:01 to 17:01",
      "Attendees watched the backup stream from 17:02 to 17:02 (moved by the team)",
    ]);
  });

  it("lists a time on the backup stream without any incident", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json({
          ...REPORT,
          incidents: [],
          backupPeriods: [
            {
              from: "2026-12-01T17:02:00.000Z",
              to: "2026-12-01T17:02:40.000Z",
              automatic: false,
            },
          ],
        }),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    expect(
      await screen.findByText(
        "Attendees watched the backup stream from 17:02 to 17:02 (moved by the team)",
      ),
    ).toBeVisible();
    expect(screen.queryByText("None.")).toBeNull();
  });

  it("says None. with no incident and no time on the backup stream", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json({ ...REPORT, incidents: [] }),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    const heading = await screen.findByRole("heading", { name: "Incidents" });
    expect(
      within(heading.parentElement ?? document.body).getByText("None."),
    ).toBeVisible();
  });

  it("compares registered and attended with the attendance expected (#2)", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json({
          ...REPORT,
          event: { ...REPORT.event, expectedAttendance: 8 },
        }),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    expect(
      await screen.findByRole("heading", { name: "Report: Launch" }),
    ).toBeInTheDocument();
    expect(figure("Registration", "Registered")).toBe("5");
    const registration = within(
      screen.getByRole("heading", { name: "Registration" }).parentElement ??
        document.body,
    );
    expect(registration.getByText("63% of the 8 expected")).toBeInTheDocument();
    expect(registration.getByText("38% of the 8 expected")).toBeInTheDocument();
  });

  it("explains that a report comes once the event has completed", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json(problem(409, "REPORT_NOT_AVAILABLE"), {
          status: 409,
        }),
      ),
    );
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    expect(await screen.findByText("No report yet")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Report",
    );
    expect(
      screen.getByText("An event has a report once it has completed."),
    ).toBeInTheDocument();
  });

  it("downloads the CSV under the event's name", async () => {
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
        HttpResponse.json(REPORT),
      ),
      http.get(
        `*/api/v1/events/${EVENT_ID}/report.csv`,
        () =>
          new HttpResponse("metric,value\r\n", {
            headers: { "content-type": "text/csv" },
          }),
      ),
    );
    const created = vi.fn((blob: Blob) => {
      saved.push(blob);
      return "blob:report";
    });
    const saved: Blob[] = [];
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this.download);
      });
    const clicked: string[] = [];
    renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Download CSV" }));

    await expect.poll(() => clicked).toEqual(["report-launch-ab12.csv"]);
    expect(await saved[0]?.text()).toBe("metric,value\r\n");
    click.mockRestore();
  });

  describe("a stream left running after the end (#11)", () => {
    const MUX = "https://stream.mux.com/abc123.m3u8";

    function serveAfterEnd(...states: object[]) {
      let call = 0;
      server.use(
        http.get(`*/api/v1/events/${EVENT_ID}/report`, () =>
          HttpResponse.json(REPORT),
        ),
        http.get(`*/api/v1/events/${EVENT_ID}/stream/after-end`, () => {
          const state = states[Math.min(call, states.length - 1)];
          call += 1;
          return HttpResponse.json({
            url: MUX,
            checkedAt: "2026-12-01T17:04:00.000Z",
            checkingUntil: "2026-12-01T17:33:05.000Z",
            ...state,
          });
        }),
      );
    }

    it("says the stream is still live at the provider, with where to stop it, until it has stopped", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        serveAfterEnd({ state: "STILL_LIVE" }, { state: "STOPPED" });
        renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

        expect(
          await screen.findByText(
            "Your stream is still live at Mux (checked at 17:04).",
          ),
        ).toBeVisible();
        expect(
          screen.getByText(/Mux may still be billing for it/),
        ).toBeVisible();
        expect(
          screen.getByRole("link", { name: /Stop the stream at Mux/ }),
        ).toHaveAttribute("href", "https://dashboard.mux.com");

        await vi.advanceTimersByTimeAsync(AFTER_END_POLL_MS);

        expect(
          await screen.findByText(/The stream has stopped at Mux/),
        ).toBeVisible();
        expect(screen.queryByText(/still live at Mux/)).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("says the same of the backup stream, on its own (FR-ST-5)", async () => {
      serveAfterEnd({
        state: "STOPPED",
        backup: {
          state: "STILL_LIVE",
          url: "https://customer-ab12.cloudflarestream.com/xyz/manifest/video.m3u8",
          checkedAt: "2026-12-01T17:04:00.000Z",
        },
      });
      renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

      expect(
        await screen.findByText(
          "Your backup stream is still live at Cloudflare Stream (checked at 17:04).",
        ),
      ).toBeVisible();
      expect(
        screen.getByRole("link", {
          name: /Stop the backup stream at Cloudflare Stream/,
        }),
      ).toHaveAttribute(
        "href",
        "https://dash.cloudflare.com/?to=/:account/stream",
      );
      expect(screen.getByText(/The stream has stopped at Mux/)).toBeVisible();
      expect(screen.queryByText(/Your stream is still live/)).toBeNull();
    });

    it("follows a backup stream still checked, until it has stopped", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const backup = {
          url: "https://customer-ab12.cloudflarestream.com/xyz/manifest/video.m3u8",
          checkedAt: "2026-12-01T17:04:00.000Z",
        };
        serveAfterEnd(
          { state: "STOPPED", backup: { ...backup, state: "CHECKING" } },
          { state: "STOPPED", backup: { ...backup, state: "STOPPED" } },
        );
        renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);
        await screen.findByText(/The stream has stopped at Mux/);
        expect(screen.queryByText(/backup stream/)).toBeNull();

        await vi.advanceTimersByTimeAsync(AFTER_END_POLL_MS);

        expect(
          await screen.findByText(
            /The backup stream has stopped at Cloudflare Stream/,
          ),
        ).toBeVisible();
      } finally {
        vi.useRealTimers();
      }
    });

    it("says nothing while there is nothing to say", async () => {
      serveAfterEnd({ state: "CHECKING", checkedAt: null });
      renderScreen(<ReportPage eventId={EVENT_ID} />, OWNER);

      await screen.findByRole("region", { name: "Polls" });
      expect(screen.queryByText(/still live/)).toBeNull();
      expect(screen.queryByText(/has stopped/)).toBeNull();
    });
  });
});
