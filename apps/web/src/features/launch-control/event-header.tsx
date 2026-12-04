"use client";

import type { EventDetail, EventStatus } from "@goliveboard/contracts";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatInZone } from "@/lib/time";

import { EventLifecycle } from "../events/event-lifecycle";
import { EventStatusBadge, transitionLabel } from "../events/event-status";
import { EventTabs } from "../events/event-tabs";
import { ConfirmTransition } from "./confirm-transition";
import type { Move } from "./use-move";
import type { LaunchControl } from "./use-launch-control";

/** Moves that cannot be undone are confirmed first. */
export const CONFIRM: ReadonlySet<EventStatus> = new Set([
  "CANCELLED",
  "ARCHIVED",
  "COMPLETED",
]);

export function EventHeader({
  control,
  event,
  move,
  offered,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  move: Move;
  /** The move the current task card offers, left out here to offer it once. */
  offered?: EventStatus;
}>) {
  const transitions = event.allowedTransitions.filter((to) => to !== offered);
  return (
    <header className="grid gap-4">
      <Link
        href="/events"
        className="text-sm text-muted-foreground hover:underline"
      >
        ← All events
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
        <EventStatusBadge status={event.status} />
      </div>
      <p className="text-muted-foreground">
        {formatInZone(event.startsAt, event.timeZone)} –{" "}
        {formatInZone(event.endsAt, event.timeZone)}
      </p>
      <EventTabs event={event} current="launch-control" />
      <EventLifecycle status={event.status} />
      {control.canEdit && transitions.length > 0 ? (
        <div
          className="flex flex-wrap gap-2"
          aria-label="Change status"
          role="group"
        >
          {transitions.map((to) =>
            CONFIRM.has(to) ? (
              <ConfirmTransition
                key={to}
                label={transitionLabel(event.status, to)}
                disabled={move.isPending}
                onConfirm={() => {
                  move.to(to);
                }}
              />
            ) : (
              <Button
                key={to}
                // The current task card holds the main action.
                variant="outline"
                disabled={move.isPending}
                onClick={() => {
                  move.to(to);
                }}
              >
                {transitionLabel(event.status, to)}
              </Button>
            ),
          )}
        </div>
      ) : null}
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
