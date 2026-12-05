"use client";

import type { CurrentTask, EventDetail } from "@goliveboard/contracts";

import { Button } from "@/components/ui/button";

import { AccessPolicyEditor } from "./access-policy-section";
import { HoldingSlateEditor } from "./holding-slate-section";
import { TaskDetails, useRunbookTasks, useToggleTask } from "./runbook-section";
import { StreamUrlEditor } from "./stream-section";
import type { LaunchControl } from "./use-launch-control";

/**
 * What the current task needs and nothing else (independent review,
 * December 2026: moving a whole section into the card carried its every
 * control, and remounting it lost what was typed). The full sections stay
 * in All settings, apart from this.
 */
export function TaskAction({
  task,
  control,
  event,
  demoStreamUrl,
  onDirtyChange,
  onShowSetting,
}: Readonly<{
  task: CurrentTask;
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string;
  /** Hears whether the task's form holds unsaved input. */
  onDirtyChange: (dirty: boolean) => void;
  /** Opens All settings at a section. */
  onShowSetting: (section: string) => void;
}>) {
  switch (task.kind) {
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
      return <HoldingSlateEditor control={control} eventId={event.id} />;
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
      return task.kind satisfies never;
  }
}

/** Only the critical checks still open, each one tick away. */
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
  const open = (tasks.data ?? []).filter(
    (task) => task.isCritical && task.status !== "DONE",
  );
  return (
    <div className="grid gap-3">
      {tasks.isPending ? <p role="status">Loading the runbook…</p> : null}
      {tasks.isError ? <p role="alert">Could not load the runbook.</p> : null}
      {open.length === 0 ? null : (
        <ul aria-label="Open critical checks" className="grid gap-2">
          {open.map((task) => (
            <li
              key={task.id}
              className="flex items-center gap-3 rounded-lg border p-3"
            >
              <input
                type="checkbox"
                className="size-4"
                checked={false}
                disabled={!control.canEdit || toggle.isPending}
                aria-label={`${task.title} done`}
                onChange={() => {
                  toggle.mutate(task);
                }}
              />
              <div className="grid min-w-0 flex-1 gap-0.5 break-words">
                <span>{task.title}</span>
                <TaskDetails task={task} timeZone={event.timeZone} />
              </div>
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
        View the full runbook
      </Button>
    </div>
  );
}
