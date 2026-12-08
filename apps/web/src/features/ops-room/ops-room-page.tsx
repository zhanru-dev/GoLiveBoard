"use client";

import type {
  EventDetail,
  EventStatus,
  LiveOps,
  LiveOpsMoment,
  PublicEventStatus,
} from "@goliveboard/contracts";
import { cn } from "cn";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { timeInZone } from "@/lib/time";
import { useFitToScreen } from "@/lib/use-fit-to-screen";
import { useStreamPolicy } from "@/lib/navigation";

import { MinuteChart } from "../charts/minute-chart";
import { EventTabs } from "../events/event-tabs";
import { remember } from "../onboarding/visits";
import { useMe } from "../shell/me-context";
import { EventStatusBadge, STATUS_LABELS } from "../events/event-status";
import { LiveDesk } from "../launch-control/live-section";
import { ConfirmTransition } from "../launch-control/confirm-transition";
import { COMPLETE_EARLY } from "../launch-control/event-header";
import { MoveButton } from "../launch-control/move-button";
import { ShareWithAttendees } from "../launch-control/share-with-attendees";
import { StopStreamNote } from "../launch-control/stop-stream";
import { useReadiness } from "../launch-control/readiness-panel";
import { offeredMove } from "../launch-control/task-card";
import {
  type LaunchControl,
  useLaunchControl,
} from "../launch-control/use-launch-control";
import { useMove } from "../launch-control/use-move";
import {
  TEST_STREAM_IN_USE,
  TestStreamProvider,
  useShowsTestStream,
} from "../launch-control/test-stream";
import { Player } from "../live/player";
import { ofExpected } from "../reports/figures";
import { BackupSwitch } from "./backup-switch";
import { HoldSwitch } from "./hold-switch";
import { type Connection, useLiveOps } from "./use-live-ops";
import { ErrorBoundary } from "@/components/error-boundary";

const CONNECTION_TEXT: Record<Connection, string> = {
  CONNECTING: "Connecting…",
  LIVE: "Live",
  RECONNECTING: "Reconnecting…",
  LOST: "Disconnected",
};

/** FR-RN-7: the live state of an event, for every role. */
export function OpsRoomPage({
  eventId,
  testStreamUrl,
}: Readonly<{
  eventId: string;
  /** The deployment's test stream (DEMO_STREAM_URL), if it has one. */
  testStreamUrl?: string;
}>) {
  return (
    <TestStreamProvider url={testStreamUrl}>
      <OpsRoom eventId={eventId} />
    </TestStreamProvider>
  );
}

function OpsRoom({ eventId }: Readonly<{ eventId: string }>) {
  const { room, connection, retry } = useLiveOps(eventId);
  // The event as Launch Control has it: its stream, and what the viewer may do.
  const control = useLaunchControl(eventId);
  useStreamPolicy();
  const { workspaceId } = useMe().activeWorkspace;
  // For the getting-started checklist: this browser has seen an ops room.
  useEffect(() => {
    remember(workspaceId, "ops-room");
  }, [workspaceId]);
  return (
    // The control room is dark (docs/design/ui-direction.md): `.ink` turns
    // every component inside it dark.
    <div className="ink grid gap-6 rounded-3xl bg-background p-5 text-foreground sm:p-8">
      <header className="grid gap-2">
        {room === undefined ? (
          <Link
            href={`/events/${eventId}`}
            className="text-sm text-muted-foreground hover:underline"
          >
            ← Launch Control
          </Link>
        ) : (
          <EventTabs event={room.event} current="ops-room" />
        )}
        <div className="flex flex-wrap items-center gap-3">
          {room?.event.status === "LIVE" ? (
            <span className="flex items-center gap-2 rounded-md bg-live px-2.5 py-1 text-xs font-bold tracking-widest text-live-foreground">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-live-foreground motion-safe:animate-pulse"
              />
              ON AIR
            </span>
          ) : null}
          <h1 className="text-2xl font-semibold tracking-tight">
            {room === undefined
              ? "Operations room"
              : `Operations room: ${room.event.title}`}
          </h1>
          {room === undefined ? null : (
            <EventStatusBadge status={room.event.status} />
          )}
          {room === undefined ? null : <LiveFor room={room} />}
          <p
            role="status"
            aria-label="Connection"
            className="ml-auto text-sm text-muted-foreground"
          >
            {CONNECTION_TEXT[connection]}
          </p>
          {/* The move the event needs now, as Launch Control's card offers it. */}
          {control.event.data === undefined ? null : (
            <MainMove control={control} event={control.event.data} />
          )}
        </div>
        {control.event.data !== undefined &&
        (room?.event.status === "READY" || room?.event.status === "LIVE") ? (
          <ShareWithAttendees control={control} event={control.event.data} />
        ) : null}
      </header>
      {connection === "LOST" ? (
        <Alert variant="destructive">
          <AlertTitle>The live updates stopped</AlertTitle>
          <AlertDescription>
            <p>
              You may have been signed out, or no longer have access to this
              event.
            </p>
            <Button variant="outline" onClick={retry} className="mt-2 w-fit">
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {room !== undefined ? <Room room={room} control={control} /> : null}
      {room === undefined && connection !== "LOST" ? <p>Loading…</p> : null}
    </div>
  );
}

/**
 * The open incidents come first and stand alone; the figures, the chart and
 * the timeline each fail on their own (error-boundary.tsx), so a broken
 * chart never hides an incident.
 */
function Room({
  room,
  control,
}: Readonly<{ room: LiveOps; control: LaunchControl }>) {
  const zone = room.event.timeZone;
  const event = control.event.data;
  const panel = useRef<HTMLElement>(null);
  const panelHeight = useFitToScreen(panel);
  return (
    <>
      {/* On a wide screen the picture and the figures are on the left and
          chat, questions and polls beside them; on a phone the panel comes
          right after the picture, before the figures (the owner's
          walkthrough, December 2026). */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,53fr)_minmax(0,47fr)] lg:grid-rows-[auto_1fr]">
        <div className="grid min-w-0 gap-6 lg:col-start-1 lg:row-start-1">
          {/* With none open, only screen readers hear "None"; one that
              opens shows above the picture, and is announced at once. */}
          <section
            aria-labelledby="incidents-heading"
            className={cn(
              "grid gap-2",
              room.incidents.length === 0 && "sr-only",
            )}
          >
            <h2 id="incidents-heading" className="text-lg font-semibold">
              Open incidents
            </h2>
            {/* Incidents are announced at once (docs/05, accessibility). */}
            <div aria-live="assertive" aria-atomic="true">
              {room.incidents.length === 0 ? (
                <p className="text-muted-foreground">None.</p>
              ) : (
                <ul className="grid gap-2">
                  {room.incidents.map((incident) => (
                    <li key={incident.id}>
                      <Alert variant="destructive">
                        <AlertTitle>
                          Stream down since{" "}
                          {timeInZone(incident.openedAt, zone)}
                        </AlertTitle>
                      </Alert>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
          <ErrorBoundary what="the picture">
            <Preview
              room={room}
              control={control}
              streamUrl={event?.streamUrl ?? null}
              backupStreamUrl={event?.backupStreamUrl ?? null}
            />
          </ErrorBoundary>
        </div>
        <aside
          ref={panel}
          // On a wide screen, from where it starts to the screen's bottom,
          // so the message box is always on screen.
          style={
            panelHeight === undefined ? undefined : { height: panelHeight }
          }
          aria-label="Chat, questions and polls"
          className="flex h-[min(36rem,80dvh)] min-w-0 flex-col gap-3 self-start rounded-2xl border p-4 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-2rem)]"
        >
          {event === undefined ? (
            <p role="status">Loading chat and questions…</p>
          ) : (
            <ErrorBoundary what="chat and questions">
              <LiveDesk control={control} event={event} />
            </ErrorBoundary>
          )}
        </aside>
        <div className="grid min-w-0 gap-6 lg:col-start-1 lg:row-start-2">
          <ErrorBoundary what="the figures">
            <section aria-label="Figures" className="grid gap-3 sm:grid-cols-2">
              <Tile title="Stream">
                <StreamState status={room.stream} zone={zone} />
              </Tile>
              {room.backupStream === null ? null : (
                <Tile title="Backup stream">
                  <StreamState status={room.backupStream} zone={zone} />
                </Tile>
              )}
              <Tile title="Watching now">
                <p className="figures text-3xl font-semibold">
                  {room.audience.current}
                </p>
                {room.event.expectedAttendance === null ? null : (
                  <p className="text-sm text-muted-foreground">
                    {ofExpected(
                      room.audience.current,
                      room.event.expectedAttendance,
                    )}
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  <span>Peak {room.audience.peak}</span> ·{" "}
                  <span>{room.audience.registered} registered</span>
                </p>
              </Tile>
              <Tile title="Chat">
                <p className="figures text-3xl font-semibold">
                  {room.rates.messagesPerMinute}
                </p>
                <p className="text-sm text-muted-foreground">
                  messages a minute
                </p>
              </Tile>
              <Tile title="Questions">
                <p className="figures text-3xl font-semibold">
                  {room.rates.questionsPerMinute}
                </p>
                <p className="text-sm text-muted-foreground">
                  questions a minute
                </p>
              </Tile>
            </section>
          </ErrorBoundary>
          <ErrorBoundary what="the audience chart">
            <section aria-labelledby="audience-heading" className="grid gap-2">
              <h2 id="audience-heading" className="text-lg font-semibold">
                Audience
              </h2>
              <MinuteChart
                label="Viewers per minute"
                unit={{ one: "viewer", other: "viewers" }}
                timeZone={zone}
                points={room.audience.series.map(({ minute, viewers }) => ({
                  minute,
                  value: viewers,
                }))}
              />
            </section>
          </ErrorBoundary>
          <ErrorBoundary what="the timeline">
            <section aria-labelledby="timeline-heading" className="grid gap-2">
              <h2 id="timeline-heading" className="text-lg font-semibold">
                Timeline
              </h2>
              {room.timeline.length === 0 ? (
                <p className="text-muted-foreground">Nothing yet.</p>
              ) : (
                <ol className="grid gap-1">
                  {room.timeline.map((moment, index) => (
                    // The timeline only grows at its end.
                    <li key={index}>
                      <time
                        dateTime={moment.at}
                        className="figures mr-2 text-muted-foreground"
                      >
                        {timeInZone(moment.at, zone)}
                      </time>{" "}
                      {describe(moment)}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </ErrorBoundary>
        </div>
      </div>
    </>
  );
}

/** The page plays the stream to staff as attendees see it. */
const PUBLIC_STATUS: Readonly<Record<EventStatus, PublicEventStatus>> = {
  DRAFT: "UPCOMING",
  CONFIGURING: "UPCOMING",
  READY: "UPCOMING",
  LIVE: "LIVE",
  COMPLETED: "ENDED",
  ARCHIVED: "ENDED",
  CANCELLED: "CANCELLED",
};

/**
 * What attendees see, beside chat and questions (the owner's walkthrough,
 * December 2026: the operations room showed figures but no picture).
 */
function Preview({
  room,
  control,
  streamUrl,
  backupStreamUrl,
}: Readonly<{
  room: LiveOps;
  control: LaunchControl;
  streamUrl: string | null;
  /** FR-ST-5: the backup's address, if the event has one. */
  backupStreamUrl: string | null;
}>) {
  const live = room.event.status === "LIVE";
  // What attendees are given: the backup while they are on it.
  const watched = room.event.onBackup ? backupStreamUrl : streamUrl;
  const testStream = useShowsTestStream({ streamUrl });
  return (
    <section aria-labelledby="picture-heading" className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="picture-heading" className="text-lg font-semibold">
          What attendees see
        </h2>
        <p className="text-sm text-muted-foreground">
          Muted, a few seconds behind the stream
        </p>
      </div>
      {live ? (
        <HoldSwitch
          control={control}
          eventId={room.event.id}
          onHold={room.event.onHold}
        />
      ) : null}
      {live && backupStreamUrl !== null ? (
        <BackupSwitch control={control} room={room} />
      ) : null}
      <Player
        status={PUBLIC_STATUS[room.event.status]}
        onHold={live && room.event.onHold}
        streamUrl={watched}
        liveSince={live ? (wentLiveAt(room) ?? null) : null}
        slate={null}
        title={room.event.title}
      />
      {testStream ? (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
          <strong className="font-medium">Test stream.</strong>{" "}
          {TEST_STREAM_IN_USE}
        </p>
      ) : null}
    </section>
  );
}

/** When the event last went live, from its timeline. */
function wentLiveAt(room: LiveOps): string | undefined {
  return room.timeline.findLast(
    (moment) => moment.kind === "STATUS_CHANGED" && moment.to === "LIVE",
  )?.at;
}

/** How long the event has been live, every second. */
function LiveFor({ room }: Readonly<{ room: LiveOps }>) {
  const wentLive = wentLiveAt(room);
  const elapsed = useElapsed(
    room.event.status === "LIVE" ? wentLive : undefined,
  );
  return elapsed === undefined ? null : (
    <p className="text-sm text-muted-foreground">
      Live for <span className="figures text-foreground">{elapsed}</span>
    </p>
  );
}

/** Hours, minutes and seconds since `since`, every second; undefined without it. */
function useElapsed(since: string | undefined): string | undefined {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === undefined) {
      return;
    }
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [since]);
  if (since === undefined) {
    return undefined;
  }
  const seconds = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

function MainMove({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  const readiness = useReadiness(control, event.id);
  const move = useMove(control, event.id);
  const task = readiness.data?.task;
  const to = offeredMove(task, event, control.canEdit);
  if (to !== undefined) {
    return <MoveButton to={to} event={event} move={move} />;
  }
  // Before the end time the task is to run it live, and offers no move:
  // ending early is here too, where the team is while live (the owner's
  // newcomer test, 8 December 2026: it was only under Launch Control's
  // More actions).
  return control.canEdit && task?.kind === "RUN_LIVE" ? (
    <ConfirmTransition
      label={COMPLETE_EARLY.label}
      description={COMPLETE_EARLY.confirm}
      disabled={move.isPending}
      note={
        <StopStreamNote
          streamUrl={event.streamUrl}
          backupStreamUrl={event.backupStreamUrl}
        />
      }
      onConfirm={() => {
        move.to("COMPLETED");
      }}
    />
  ) : null;
}

/** A stream's latest check: reachable, or down and why (FR-ST-2). */
function StreamState({
  status,
  zone,
}: Readonly<{ status: LiveOps["stream"]; zone: string }>) {
  if (status === null) {
    return <p>Not checked yet</p>;
  }
  return (
    <>
      <p
        className={`flex items-center gap-2 text-2xl font-semibold ${status.ok ? "" : "text-danger"}`}
      >
        <span
          aria-hidden="true"
          className={`size-2.5 rounded-full ${status.ok ? "bg-success" : "bg-live"}`}
        />
        {status.ok ? "Reachable" : "Down"}
      </p>
      <p className="text-sm text-muted-foreground">
        {status.ok
          ? `${String(status.latencyMs)} ms, `
          : `${status.failure ?? "No answer"}. `}
        {status.ok ? "checked" : "Checked"} at{" "}
        {timeInZone(status.checkedAt, zone)}
      </p>
    </>
  );
}

function Tile({
  title,
  children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="sr-only">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function describe(moment: LiveOpsMoment): string {
  switch (moment.kind) {
    case "STATUS_CHANGED":
      return `${STATUS_LABELS[moment.from]} → ${STATUS_LABELS[moment.to]}`;
    case "INCIDENT_OPENED":
      return "Stream down";
    case "INCIDENT_RESOLVED":
      return "Stream back";
    case "HOLD_STARTED":
      return "Holding slate shown to attendees";
    case "HOLD_ENDED":
      return "Stream shown again";
    case "BACKUP_STARTED":
      return moment.automatic
        ? "Attendees moved to the backup stream automatically"
        : "Attendees moved to the backup stream";
    case "BACKUP_ENDED":
      return "Attendees back on the main stream";
  }
}
