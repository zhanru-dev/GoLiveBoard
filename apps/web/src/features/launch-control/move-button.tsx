"use client";

import type { EventDetail, EventStatus } from "@goliveboard/contracts";

import { Button } from "@/components/ui/button";

import { transitionLabel } from "../events/event-status";
import { ConfirmTransition } from "./confirm-transition";
import { CONFIRM } from "./event-header";
import { StopStreamNote } from "./stop-stream";
import { TEST_STREAM_IN_USE, useShowsTestStream } from "./test-stream";
import type { Move } from "./use-move";

/**
 * The button for the current task's move, in the task card and in the
 * operations room. A move that cannot be undone is confirmed first; so is
 * going live with the test stream (decision D): attendees would see a
 * sample video, not the event.
 */
export function MoveButton({
  to,
  event,
  move,
  className,
}: Readonly<{
  to: EventStatus;
  event: EventDetail;
  move: Move;
  className?: string;
}>) {
  const testStream = useShowsTestStream(event);
  const label = transitionLabel(event.status, to);
  if (CONFIRM.has(to)) {
    return (
      <ConfirmTransition
        label={label}
        variant="default"
        disabled={move.isPending}
        note={
          to === "COMPLETED" ? (
            <StopStreamNote
              streamUrl={event.streamUrl}
              backupStreamUrl={event.backupStreamUrl}
            />
          ) : undefined
        }
        onConfirm={() => {
          move.to(to);
        }}
      />
    );
  }
  if (to === "LIVE" && testStream) {
    return (
      <ConfirmTransition
        label={label}
        variant="destructive"
        disabled={move.isPending}
        description={`${TEST_STREAM_IN_USE} To show your event, put your provider's link in first, under Stream.`}
        onConfirm={() => {
          move.to(to);
        }}
      />
    );
  }
  return (
    <Button
      variant={to === "LIVE" ? "destructive" : "default"}
      className={className}
      disabled={move.isPending}
      onClick={() => {
        move.to(to);
      }}
    >
      {label}
    </Button>
  );
}
