"use client";

import { EventReport } from "@goliveboard/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect } from "react";

import { Download } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/panel";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api, ApiError, apiText } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { saveFile } from "@/lib/save-file";
import { formatInZone, timeInZone } from "@/lib/time";

import { MinuteChart } from "../charts/minute-chart";
import { EventPageHeader } from "../events/event-page-header";
import { Figure, FigureRow, ofExpected, share } from "./figures";
import { remember } from "../onboarding/visits";
import { StreamAfterEndNotice } from "./stream-after-end";
import { useMe } from "../shell/me-context";

/** FR-RC-3: the report of a completed event, for every role. */
export function ReportPage({ eventId }: Readonly<{ eventId: string }>) {
  const { workspaceId } = useMe().activeWorkspace;
  // For the demo guide: this browser has opened a report.
  useEffect(() => {
    remember(workspaceId, "report");
  }, [workspaceId]);
  const report = useQuery({
    queryKey: ["report", workspaceId, eventId],
    queryFn: ({ signal }) =>
      api(`/events/${eventId}/report`, {
        schema: EventReport,
        workspaceId,
        signal,
      }),
    retry: false,
  });
  const download = useMutation({
    mutationFn: async (slug: string) => {
      const csv = await apiText(`/events/${eventId}/report.csv`, {
        workspaceId,
      });
      saveFile(`report-${slug}.csv`, csv);
    },
    onError: (error) => {
      toast.error(errorMessage(error));
    },
  });

  return (
    <div className="grid gap-6">
      {report.data === undefined ? (
        <>
          <Link
            href={`/events/${eventId}`}
            className="text-sm text-muted-foreground hover:underline"
          >
            ← Launch Control
          </Link>
          <h1 className="type-h1">Report</h1>
        </>
      ) : (
        <EventPageHeader
          event={report.data.event}
          current="report"
          label={`Report: ${report.data.event.title}`}
          subtitle={
            <>
              {formatInZone(
                report.data.event.startsAt,
                report.data.event.timeZone,
              )}{" "}
              –{" "}
              {formatInZone(
                report.data.event.endsAt,
                report.data.event.timeZone,
              )}
            </>
          }
          actions={
            <Button
              variant="outline"
              disabled={download.isPending}
              onClick={() => {
                download.mutate(report.data.event.slug);
              }}
            >
              <Download aria-hidden="true" />
              Download CSV
            </Button>
          }
        />
      )}
      {report.isPending ? <p>Loading…</p> : null}
      {report.isError ? <NoReport error={report.error} /> : null}
      {report.data === undefined ? null : (
        <StreamAfterEndNotice
          eventId={eventId}
          workspaceId={workspaceId}
          zone={report.data.event.timeZone}
        />
      )}
      {report.data === undefined ? null : <Report report={report.data} />}
    </div>
  );
}

function NoReport({ error }: Readonly<{ error: Error }>) {
  const notYet =
    error instanceof ApiError && error.problem.code === "REPORT_NOT_AVAILABLE";
  return (
    <Alert variant={notYet ? "default" : "destructive"}>
      <AlertTitle>
        {notYet ? "No report yet" : "The report could not be loaded"}
      </AlertTitle>
      <AlertDescription>
        {notYet
          ? "An event has a report once it has completed."
          : errorMessage(error)}
      </AlertDescription>
    </Alert>
  );
}

function Report({ report }: Readonly<{ report: EventReport }>) {
  const { event, funnel, audience, questions, chat, incidents } = report;
  const zone = event.timeZone;
  return (
    <>
      <section aria-labelledby="funnel-heading" className="grid gap-3">
        <h2 id="funnel-heading" className="type-h3 font-[650]">
          Registration
        </h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Figure
            term="Registered"
            value={funnel.registered}
            note={ofExpected(funnel.registered, event.expectedAttendance)}
          />
          <Figure
            term="Confirmed their address"
            value={funnel.verified}
            share={share(funnel.verified, funnel.registered)}
          />
          <Figure
            term="Attended"
            value={funnel.attended}
            share={share(funnel.attended, funnel.registered)}
            note={ofExpected(funnel.attended, event.expectedAttendance)}
          />
        </dl>
      </section>
      <Panel title="Audience">
        <div className="grid gap-5">
          <dl className="flex flex-wrap gap-x-12 gap-y-4">
            <Figure bare term="Peak" value={audience.peak} />
            <Figure bare term="Average" value={audience.average} />
          </dl>
          <MinuteChart
            label="Viewers per minute, with incidents shaded"
            unit={{ one: "viewer", other: "viewers" }}
            timeZone={zone}
            points={audience.series.map((point) => ({
              minute: point.minute,
              value: point.viewers,
              marked: point.incident,
            }))}
          />
        </div>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Interaction">
          <dl className="grid">
            <FigureRow term="Questions asked" value={questions.asked} />
            <FigureRow
              term="Questions answered"
              value={questions.answered}
              share={share(questions.answered, questions.asked)}
            />
            <FigureRow term="Chat messages" value={chat.messages} />
          </dl>
        </Panel>
        <Panel title="Incidents">
          {incidents.length === 0 && report.backupPeriods.length === 0 ? (
            <p className="text-muted-foreground">None.</p>
          ) : (
            <ul className="grid text-sm">
              {streamHistory(report).map((line) => (
                <li
                  key={line.key}
                  className="border-b py-3 first:pt-0 last:border-0 last:pb-0"
                >
                  {line.kind === "INCIDENT"
                    ? `Stream down from ${timeInZone(line.from, zone)} ${
                        line.to === null
                          ? "until the end"
                          : `to ${timeInZone(line.to, zone)}`
                      }`
                    : `Attendees watched the backup stream from ${timeInZone(line.from, zone)} to ${timeInZone(line.to, zone)} (${
                        line.automatic
                          ? "moved automatically"
                          : "moved by the team"
                      })`}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      {report.polls.length === 0 ? null : (
        <Panel title="Polls">
          <div className="grid gap-6">
            {report.polls.map((poll) => (
              <div key={poll.id} className="grid gap-2">
                <h3 className="font-[650]">{poll.question}</h3>
                <ul className="grid text-sm">
                  {poll.options.map((option) => (
                    <li
                      key={option.label}
                      className="flex gap-2 border-b py-2.5 last:border-0"
                    >
                      <span className="grow">{option.label}</span>
                      <span className="tabular-nums">
                        {option.votes} {share(option.votes, poll.totalVotes)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  {poll.totalVotes}{" "}
                  {poll.totalVotes === 1 ? "answer" : "answers"}
                </p>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <p className="text-xs text-muted-foreground">
        Audience figures as of {formatInZone(report.generatedAt, zone)}.
      </p>
    </>
  );
}

type HistoryLine =
  | {
      kind: "INCIDENT";
      key: string;
      from: string;
      to: string | null;
    }
  | {
      kind: "BACKUP";
      key: string;
      from: string;
      to: string;
      automatic: boolean;
    };

/**
 * The stream's incidents and, FR-ST-5, when attendees watched the backup
 * instead, in the order they began: what the outages meant for attendees.
 */
function streamHistory(report: EventReport): HistoryLine[] {
  return [
    ...report.incidents.map((incident): HistoryLine => ({
      kind: "INCIDENT",
      key: incident.id,
      from: incident.openedAt,
      to: incident.resolvedAt,
    })),
    ...report.backupPeriods.map((period): HistoryLine => ({
      kind: "BACKUP",
      key: `backup-${period.from}`,
      from: period.from,
      to: period.to,
      automatic: period.automatic,
    })),
  ].sort((a, b) => Date.parse(a.from) - Date.parse(b.from));
}
