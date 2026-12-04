"use client";

import type {
  CurrentTask,
  CurrentTaskKind,
  EventDetail,
  EventStatus,
  NextAction,
  PreparationStep,
} from "@goliveboard/contracts";
import { cn } from "cn";
import { Check } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";

import { transitionLabel } from "../events/event-status";
import { ConfirmTransition } from "./confirm-transition";
import { CONFIRM } from "./event-header";
import { SECTION_IDS } from "./readiness-panel";
import type { Move } from "./use-move";

/** The tasks done by moving the event on, and where they move it. */
const MOVES: Partial<Readonly<Record<CurrentTaskKind, EventStatus>>> = {
  START_CONFIGURING: "CONFIGURING",
  MARK_READY: "READY",
  GO_LIVE: "LIVE",
  COMPLETE_EVENT: "COMPLETED",
};

/** The move the card offers for a task, if the viewer may make it now. */
function offeredMove(
  task: CurrentTask | undefined,
  event: EventDetail,
  canEdit: boolean,
): EventStatus | undefined {
  const to = task === undefined ? undefined : MOVES[task.kind];
  if (
    to === undefined ||
    task?.canAct !== true ||
    !canEdit ||
    !event.allowedTransitions.includes(to)
  ) {
    return undefined;
  }
  return to;
}

/**
 * The one thing to do now, with why and what follows, and while the event
 * is being prepared, the steps and where it is in them (docs/03, section
 * 3.1). A task done in a section brings that section into the card.
 */
export function TaskCard({
  task,
  steps,
  improvements = [],
  event,
  move,
  canEdit,
  children,
}: Readonly<{
  task: CurrentTask;
  steps: readonly PreparationStep[];
  /** What would still raise the score, shown when only improvements are left. */
  improvements?: readonly NextAction[];
  event: EventDetail;
  move: Move;
  canEdit: boolean;
  /** The section where the task is done, if it has one. */
  children?: ReactNode;
}>) {
  const announcement = useAnnouncement(task);
  const to = offeredMove(task, event, canEdit);
  return (
    <section
      aria-labelledby="current-task-heading"
      className="grid gap-5 rounded-2xl border-2 border-primary/40 bg-card p-5 sm:p-6"
    >
      <div className="grid gap-2">
        <h2
          id="current-task-heading"
          className="text-sm font-semibold tracking-wide text-primary uppercase"
        >
          What to do now
        </h2>
        <p className="text-xl font-semibold tracking-tight">{task.title}</p>
        <p className="max-w-prose text-sm leading-relaxed">{task.reason}</p>
        {task.outcome === "" ? null : (
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            <strong className="font-medium">Then:</strong> {task.outcome}
          </p>
        )}
        {task.canAct ? null : (
          <p className="text-sm text-muted-foreground">
            This is for a Manager or Owner of the workspace to do.
          </p>
        )}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
      <Action task={task} event={event} move={move} to={to} />
      {task.kind === "MARK_READY" && improvements.length > 0 ? (
        <Improvements improvements={improvements} />
      ) : null}
      {children}
      {steps.length === 0 ? null : <Steps steps={steps} />}
    </section>
  );
}

function Action({
  task,
  event,
  move,
  to,
}: Readonly<{
  task: CurrentTask;
  event: EventDetail;
  move: Move;
  to: EventStatus | undefined;
}>) {
  if (to !== undefined) {
    const label = transitionLabel(event.status, to);
    return (
      <div>
        {CONFIRM.has(to) ? (
          <ConfirmTransition
            label={label}
            variant="default"
            disabled={move.isPending}
            onConfirm={() => {
              move.to(to);
            }}
          />
        ) : (
          <Button
            variant={to === "LIVE" ? "destructive" : "default"}
            disabled={move.isPending}
            onClick={() => {
              move.to(to);
            }}
          >
            {label}
          </Button>
        )}
      </div>
    );
  }
  const link = LINKS[task.kind];
  if (link === undefined) {
    return null;
  }
  return (
    <div>
      <Link
        href={`/events/${event.id}/${link.page}`}
        className={buttonVariants()}
      >
        {link.label}
      </Link>
    </div>
  );
}

/** The tasks done on another page of the event. */
const LINKS: Partial<
  Readonly<Record<CurrentTaskKind, { page: string; label: string }>>
> = {
  RUN_LIVE: { page: "live", label: "Open the operations room" },
  READ_REPORT: { page: "report", label: "Open the report" },
};

/**
 * Once nothing blocks the event, the points left are optional: say what
 * they are instead of only how many.
 */
function Improvements({
  improvements,
}: Readonly<{ improvements: readonly NextAction[] }>) {
  return (
    <div className="grid gap-1.5 text-sm">
      <h3 className="font-medium">Optional, now or later</h3>
      <ul className="grid list-disc gap-1 pl-5">
        {improvements.map((improvement) => (
          <li key={improvement.criterion}>
            <a
              href={`#${SECTION_IDS[improvement.section]}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {improvement.action}
            </a>{" "}
            <span className="figures text-muted-foreground">
              (+{improvement.gain})
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STATE_WORDS: Readonly<Record<PreparationStep["state"], string>> = {
  DONE: "done",
  CURRENT: "now",
  TO_DO: "to do",
};

function Steps({ steps }: Readonly<{ steps: readonly PreparationStep[] }>) {
  return (
    <ol
      aria-label="Preparation steps"
      className="grid gap-2 border-t pt-4 text-sm"
    >
      {steps.map((step, index) => (
        <li
          key={step.kind}
          aria-current={step.state === "CURRENT" ? "step" : undefined}
          className={cn(
            "flex items-center gap-2",
            step.state === "DONE" && "text-success",
            step.state === "CURRENT" && "font-semibold",
            step.state === "TO_DO" && "text-subtle-foreground",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "figures flex size-5 shrink-0 items-center justify-center rounded-full text-xs",
              step.state === "DONE" && "bg-success-soft",
              step.state === "CURRENT" && "bg-foreground text-background",
              step.state === "TO_DO" && "bg-secondary",
            )}
          >
            {step.state === "DONE" ? (
              <Check className="size-3" strokeWidth={3} />
            ) : (
              index + 1
            )}
          </span>
          {step.title}
          <span className="sr-only"> ({STATE_WORDS[step.state]})</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * What a screen reader hears when the task changes after something was
 * done (not when the page first loads, which reads the card anyway).
 */
function useAnnouncement(task: CurrentTask): string {
  const [seen, setSeen] = useState(task.kind);
  const [announcement, setAnnouncement] = useState("");
  if (seen !== task.kind) {
    setSeen(task.kind);
    setAnnouncement(`Next: ${task.title}`);
  }
  return announcement;
}
