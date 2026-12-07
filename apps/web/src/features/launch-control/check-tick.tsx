"use client";

import type {
  EventDetail,
  EventStatus,
  RunbookTask,
} from "@goliveboard/contracts";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { LaunchControl } from "./use-launch-control";

/**
 * Once the event has gone live, the checklist is the record of what was
 * confirmed before, and nothing in it changes (#7; the API refuses with
 * CHECKLIST_LOCKED).
 */
export function checklistLocked(status: EventStatus): boolean {
  return status === "LIVE" || status === "COMPLETED";
}

/**
 * A check's tick (#7, the owner's walkthrough, December 2026). Ticking says
 * someone confirmed it, and never asks. Unticking asks first only when it
 * matters: a critical check of an event that is ready, which then cannot go
 * live until the check is ticked again. A tick put back while preparing
 * costs nothing, so it is not asked about.
 */
export function CheckTick({
  control,
  event,
  task,
  toggle,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  task: RunbookTask;
  /** useToggleTask's mutation. */
  toggle: { mutate: (task: RunbookTask) => void; isPending: boolean };
}>) {
  const [asking, setAsking] = useState(false);
  const done = task.status === "DONE";
  const askFirst = done && task.isCritical && event.status === "READY";
  return (
    <>
      <input
        type="checkbox"
        className="size-4"
        checked={done}
        disabled={
          !control.canEdit || toggle.isPending || checklistLocked(event.status)
        }
        aria-label={`${task.title} done`}
        onChange={() => {
          if (askFirst) {
            setAsking(true);
          } else {
            toggle.mutate(task);
          }
        }}
      />
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reopen “{task.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The event is ready. While this critical check is open, it cannot
              go live: tick it again once it is done.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it ticked</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                toggle.mutate(task);
              }}
            >
              Reopen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
