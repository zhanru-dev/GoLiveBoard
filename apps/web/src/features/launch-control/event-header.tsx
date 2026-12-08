"use client";

import type {
  CurrentTask,
  EventDetail,
  EventStatus,
} from "@goliveboard/contracts";
import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatInZone } from "@/lib/time";

import { EventLifecycle } from "../events/event-lifecycle";
import { EventStatusBadge, transitionLabel } from "../events/event-status";
import { EventTabs } from "../events/event-tabs";
import { ConfirmTransition } from "./confirm-transition";
import { TEST_STREAM_IN_USE, useShowsTestStream } from "./test-stream";
import type { Move } from "./use-move";
import type { LaunchControl } from "./use-launch-control";

/** Moves that cannot be undone are confirmed first. */
export const CONFIRM: ReadonlySet<EventStatus> = new Set([
  "CANCELLED",
  "ARCHIVED",
  "COMPLETED",
]);

export interface OtherMove {
  readonly to: EventStatus;
  readonly label: string;
  /** Asked before the move, if it is confirmed first. */
  readonly confirm?: string;
}

const IRREVERSIBLE = "This cannot be undone.";

/** Completing before the end time, from here or the operations room. */
export const COMPLETE_EARLY = {
  label: "Complete event early",
  confirm: `It has not reached its end time. ${IRREVERSIBLE}`,
} as const;

/**
 * The moves offered besides the current task's (independent review,
 * December 2026: the header offered every lawful move, so it could offer
 * marking ready while blockers were left, and going live days early while
 * the task said to wait). Only corrections and exits, and going live early
 * as a confirmed exception: a step forward is the task card's alone, so
 * none of these is ever the move the card offers.
 */
export function otherMoves(
  event: Pick<EventDetail, "status" | "allowedTransitions">,
  task: CurrentTask | undefined,
): OtherMove[] {
  return event.allowedTransitions.flatMap((to): OtherMove[] => {
    const label = transitionLabel(event.status, to);
    switch (to) {
      case "CANCELLED":
      case "ARCHIVED":
        return [{ to, label, confirm: IRREVERSIBLE }];
      case "DRAFT":
        return [{ to, label }];
      case "CONFIGURING":
        // Back from READY; from a draft it is the card's first step.
        return event.status === "READY" ? [{ to, label }] : [];
      case "LIVE":
        return task?.kind === "WAIT_FOR_START"
          ? [
              {
                to,
                label: "Go live early",
                confirm:
                  "Attendees see the stream at once, before the advertised start time.",
              },
            ]
          : [];
      case "COMPLETED":
        return task?.kind === "RUN_LIVE" ? [{ to, ...COMPLETE_EARLY }] : [];
      case "READY":
        return [];
      default:
        return to satisfies never;
    }
  });
}

export function EventHeader({
  control,
  event,
  move,
  task,
  onChangeTime,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  move: Move;
  /** The current task, once readiness is known. */
  task?: CurrentTask;
  /**
   * Opens the details form at the times (#8, the owner's walkthrough: the
   * schedule could only be changed under All settings), if it may change.
   */
  onChangeTime?: () => void;
}>) {
  const [pagesOpen, setPagesOpen] = useState(false);
  const pagesId = useId();
  const moves = control.canEdit ? otherMoves(event, task) : [];
  const testStream = useShowsTestStream(event);
  const compactInfo =
    event.status === "DRAFT" || task?.kind === "UPLOAD_HOLDING_SLATE";
  const pagesToggle = (
    <button
      type="button"
      aria-expanded={pagesOpen}
      aria-controls={pagesId}
      aria-label={
        compactInfo
          ? "Event info, pages, schedule and timeline"
          : "Event pages and timeline"
      }
      className="flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-primary lg:hidden"
      onClick={() => {
        setPagesOpen(!pagesOpen);
      }}
    >
      {compactInfo ? "Event info" : "Event pages and timeline"}
      <ChevronDown
        aria-hidden="true"
        className={cn("size-4", pagesOpen && "rotate-180")}
      />
    </button>
  );
  return (
    <header
      className={cn("grid gap-1 border-b pb-4", compactInfo && "max-lg:pb-2")}
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/events"
          className="inline-flex min-h-11 w-fit items-center text-sm text-muted-foreground hover:underline"
        >
          ← All events
        </Link>
        {compactInfo ? pagesToggle : null}
        {moves.length === 0 ? null : (
          <MoreActions moves={moves} move={move} testStream={testStream} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
        <EventStatusBadge status={event.status} />
      </div>
      <p
        className={cn(
          "text-muted-foreground",
          compactInfo && !pagesOpen && "max-sm:hidden",
        )}
      >
        {formatInZone(event.startsAt, event.timeZone)} –{" "}
        {formatInZone(event.endsAt, event.timeZone)}
        {onChangeTime === undefined ? null : (
          <>
            {" "}
            <button
              type="button"
              aria-label="Change the time"
              className="-my-3 inline-block px-1 py-3 font-medium text-primary hover:underline"
              onClick={onChangeTime}
            >
              Change
            </button>
          </>
        )}
      </p>
      {compactInfo ? null : pagesToggle}
      <div id={pagesId} className={cn("lg:block", !pagesOpen && "hidden")}>
        <EventTabs event={event} current="launch-control" />
        <details className="text-sm">
          <summary className="w-fit cursor-pointer py-2 text-muted-foreground">
            Event timeline
          </summary>
          <EventLifecycle status={event.status} />
        </details>
      </div>
      {move.refusal === undefined ? null : (
        <Alert variant="destructive" role="alert">
          <AlertTitle>{move.refusal.message}</AlertTitle>
          {move.refusal.blockers.length === 0 ? null : (
            <AlertDescription>
              <ul className="list-disc pl-5">
                {move.refusal.blockers.map((blocker) => (
                  <li key={blocker.criterion}>{blocker.evidence}</li>
                ))}
              </ul>
            </AlertDescription>
          )}
        </Alert>
      )}
    </header>
  );
}

/** The other moves, out of the way until asked for. */
function MoreActions({
  moves,
  move,
  testStream,
}: Readonly<{
  moves: readonly OtherMove[];
  move: Move;
  /** The event's stream is the test stream (test-stream.tsx). */
  testStream: boolean;
}>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setOpen(!open);
        }}
      >
        More actions
        <ChevronDown
          aria-hidden="true"
          className={cn("transition-transform", open && "rotate-180")}
        />
      </Button>
      {open ? (
        <div
          id={id}
          role="group"
          aria-label="Other changes of status"
          className="flex flex-wrap gap-2"
        >
          {moves.map(({ to, label, confirm }) =>
            confirm === undefined ? (
              <Button
                key={to}
                variant="outline"
                size="sm"
                disabled={move.isPending}
                onClick={() => {
                  move.to(to);
                }}
              >
                {label}
              </Button>
            ) : (
              <ConfirmTransition
                key={to}
                label={label}
                description={confirm}
                note={
                  to === "LIVE" && testStream ? (
                    <p className="text-sm font-medium">{TEST_STREAM_IN_USE}</p>
                  ) : undefined
                }
                disabled={move.isPending}
                onConfirm={() => {
                  move.to(to);
                }}
              />
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
