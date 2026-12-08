"use client";

import {
  type CurrentTaskKind,
  type EventDetail,
  RunbookTask,
} from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import { AccessPolicyEditor } from "./access-policy-section";
import { HoldingSlateEditor } from "./holding-slate-section";
import { TaskDetails, useRunbookTasks, useToggleTask } from "./runbook-section";
import { StreamUrlEditor } from "./stream-section";
import type { LaunchControl } from "./use-launch-control";
import { CheckTick, checklistLocked } from "./check-tick";

/**
 * What the current task needs and nothing else (independent review,
 * December 2026: moving a whole section into the card carried its every
 * control, and remounting it lost what was typed). The full sections stay
 * in All settings, apart from this.
 */
export function TaskAction({
  kind,
  control,
  event,
  demoStreamUrl,
  onDirtyChange,
  onShowSetting,
}: Readonly<{
  /** The task, or a step opened from the step list (step-list.tsx). */
  kind: CurrentTaskKind;
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string;
  /** Hears whether the task's form holds unsaved input. */
  onDirtyChange: (dirty: boolean) => void;
  /** Opens All settings at a section. */
  onShowSetting: (section: string) => void;
}>) {
  switch (kind) {
    case "SET_ACCESS_POLICY":
      return (
        <AccessPolicyEditor
          control={control}
          eventId={event.id}
          onDirtyChange={onDirtyChange}
        />
      );
    case "CONFIRM_STREAM":
      return (
        <StreamUrlEditor
          control={control}
          event={event}
          demoStreamUrl={demoStreamUrl}
          onDirtyChange={onDirtyChange}
        />
      );
    case "UPLOAD_HOLDING_SLATE":
      return (
        <HoldingSlateEditor
          key={event.id}
          control={control}
          eventId={event.id}
        />
      );
    case "FINISH_CRITICAL_TASKS":
      return (
        <CriticalChecks
          control={control}
          event={event}
          onShowSetting={onShowSetting}
        />
      );
    // Moves (in the card), links and waiting need no form.
    case "START_CONFIGURING":
    case "MARK_READY":
    case "WAIT_FOR_START":
    case "GO_LIVE":
    case "RUN_LIVE":
    case "COMPLETE_EVENT":
    case "READ_REPORT":
    case "NOTHING":
      return null;
    default:
      return kind satisfies never;
  }
}

/**
 * The critical checks, each one tick away. Ticked ones stay, saying who
 * confirmed them and when, and can be unticked in place (#7, the owner's
 * walkthrough, December 2026: a tick took the check off the card, so a
 * mistaken tick could only be undone under All settings).
 */
function CriticalChecks({
  control,
  event,
  onShowSetting,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  onShowSetting: (section: string) => void;
}>) {
  const tasks = useRunbookTasks(control, event.id);
  const toggle = useToggleTask(control, event.id);
  const critical = (tasks.data ?? []).filter((task) => task.isCritical);
  const open = critical.filter((task) => task.status !== "DONE");
  const none = tasks.isSuccess && critical.length === 0;
  return (
    <div className="grid gap-3">
      {none ? <NoCriticalChecks control={control} event={event} /> : null}
      {tasks.isPending ? <p role="status">Loading the checklist…</p> : null}
      {tasks.isError ? <p role="alert">Could not load the checklist.</p> : null}
      {tasks.isSuccess && !none && open.length === 0 ? (
        <p className="text-sm">Every critical check is done.</p>
      ) : null}
      {critical.length === 0 ? null : (
        <ul aria-label="Critical checks" className="grid gap-2">
          {critical.map((task) => (
            <li key={task.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3">
                <CheckTick
                  control={control}
                  event={event}
                  task={task}
                  toggle={toggle}
                />
                <span className="grid min-w-0 flex-1 gap-0.5 break-words">
                  <span
                    className={
                      task.status === "DONE"
                        ? "text-muted-foreground line-through"
                        : undefined
                    }
                  >
                    {task.title}
                  </span>
                  <TaskDetails task={task} timeZone={event.timeZone} />
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="link"
        className="justify-self-start px-0"
        onClick={() => {
          onShowSetting("runbook");
        }}
      >
        View the full checklist
      </Button>
    </div>
  );
}

/** Checks most live events need, as a start the team can edit. */
export const USUAL_CHECKS = [
  "Test the speakers' microphones",
  "Rehearse the opening",
  "Confirm every speaker has joined",
] as const;

/**
 * No critical checks yet (readiness rule version 2): add the usual ones, or
 * confirm the event needs none. Either is a decision, not a default.
 */
function NoCriticalChecks({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  const onError = (failure: Error) => toast.error(errorMessage(failure));
  const addUsual = useMutation({
    mutationFn: async () => {
      // One after another, so they keep this order in the runbook.
      for (const title of USUAL_CHECKS) {
        await api(`/events/${event.id}/runbook-tasks`, {
          method: "POST",
          body: { title, isCritical: true },
          schema: RunbookTask,
          workspaceId: control.workspaceId,
        });
      }
    },
    onSuccess: () => toast.success("The usual checks are in the checklist"),
    onError,
    onSettled: () => control.refresh(),
  });
  const waive = useMutation({
    mutationFn: () =>
      api(`/events/${event.id}/critical-checks-waiver`, {
        method: "POST",
        workspaceId: control.workspaceId,
      }),
    onSuccess: () =>
      toast.success("Noted: this event needs no critical checks"),
    onError,
    onSettled: () => control.refresh(),
  });
  // Once live, the checklist is locked: nothing can be added or waived.
  if (!control.canEdit || checklistLocked(event.status)) {
    return (
      <p className="text-sm text-muted-foreground">
        No critical checks have been added.
      </p>
    );
  }
  const busy = addUsual.isPending || waive.isPending;
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        Add the usual ones, then edit them in the runbook, or confirm this event
        needs none:
      </p>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {USUAL_CHECKS.map((title) => (
          <li key={title}>{title}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy}
          onClick={() => {
            addUsual.mutate();
          }}
        >
          Add the usual checks
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            waive.mutate();
          }}
        >
          This event needs no critical checks
        </Button>
      </div>
    </div>
  );
}
