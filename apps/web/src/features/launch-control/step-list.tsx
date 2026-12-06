"use client";

import type {
  CurrentTask,
  CurrentTaskKind,
  EventDetail,
  PreparationStep,
} from "@goliveboard/contracts";
import { cn } from "cn";
import { ArrowLeft, Check, ChevronDown, Lock } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";

import { TaskAction } from "./task-actions";
import type { LaunchControl } from "./use-launch-control";

const STATE_WORDS: Readonly<Record<PreparationStep["state"], string>> = {
  DONE: "done",
  CURRENT: "now",
  TO_DO: "to do",
};

/** The id of a step's title in the editor, to move focus there. */
export function stepTitleId(kind: CurrentTaskKind): string {
  return `step-title-${kind}`;
}

/**
 * Every preparation step, each a click away (the owner's walkthrough,
 * December 2026: the card only moved forward, and a finished step could be
 * changed only under All settings, which nothing pointed to). A step done
 * with a form opens in the editor beside the list; a locked step says, here
 * in the list, what it still needs, and leaves the editor as it is. On a
 * phone the list folds into one line.
 */
export function StepList({
  steps,
  task,
  viewing,
  onOpen,
}: Readonly<{
  steps: readonly PreparationStep[];
  /** The current task, which the editor shows unless a step is open. */
  task: CurrentTask;
  /** The step open in the editor instead of the current task, if any. */
  viewing: CurrentTaskKind | undefined;
  /** Opens a step in the editor; undefined goes back to the current task. */
  onOpen: (kind: CurrentTaskKind | undefined) => void;
}>) {
  const [unfolded, setUnfolded] = useState(false);
  const listId = useId();
  const index = steps.findIndex(({ state }) => state === "CURRENT");
  const done = steps.filter(({ state }) => state === "DONE").length;
  const summary =
    index < 0
      ? `${String(done)} of ${String(steps.length)} steps done`
      : `Step ${String(index + 1)} of ${String(steps.length)}: ${steps[index]?.title ?? ""}`;
  const open = (kind: CurrentTaskKind | undefined) => {
    setUnfolded(false);
    onOpen(kind);
  };
  return (
    <nav
      aria-label="Preparation steps"
      // One column that may be narrower than its content: the folded line
      // shortens (with an ellipsis) instead of widening the page.
      className="grid min-w-0 grid-cols-1 gap-2 text-sm lg:sticky lg:top-4"
    >
      <button
        type="button"
        aria-expanded={unfolded}
        aria-controls={listId}
        className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg border bg-card px-3 text-left font-medium lg:hidden"
        onClick={() => {
          setUnfolded(!unfolded);
        }}
      >
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 transition-transform motion-reduce:transition-none",
            unfolded && "rotate-180",
          )}
        />
      </button>
      <h2 className="px-1 font-medium text-muted-foreground max-lg:hidden">
        Steps
      </h2>
      <ol
        id={listId}
        className={cn(
          "grid gap-1 rounded-xl border bg-card p-2",
          !unfolded && "max-lg:hidden",
        )}
      >
        {steps.map((step, number) => (
          <Step
            key={step.kind}
            step={step}
            number={number + 1}
            task={task}
            shown={
              viewing === undefined
                ? step.kind === task.kind
                : step.kind === viewing
            }
            onOpen={open}
          />
        ))}
      </ol>
    </nav>
  );
}

function Step({
  step,
  number,
  task,
  shown,
  onOpen,
}: Readonly<{
  step: PreparationStep;
  number: number;
  task: CurrentTask;
  /** Whether the editor shows this step now. */
  shown: boolean;
  onOpen: (kind: CurrentTaskKind | undefined) => void;
}>) {
  const [explained, setExplained] = useState(false);
  const hintId = useId();
  const current = step.kind === task.kind;
  const locked = step.needs.length > 0;
  const words = [
    STATE_WORDS[step.state],
    ...(locked ? ["locked"] : []),
    ...(shown ? ["shown"] : []),
  ].join(", ");
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "figures flex size-5 shrink-0 items-center justify-center rounded-full text-xs",
          step.state === "DONE" && "bg-success-soft text-success",
          step.state === "CURRENT" && "bg-foreground text-background",
          step.state === "TO_DO" && "bg-secondary",
        )}
      >
        <Marker step={step} number={number} />
      </span>
      <span className="min-w-0 flex-1 text-left break-words">
        {step.title}
        {step.state === "CURRENT" ? (
          <span
            aria-hidden="true"
            className="text-xs whitespace-nowrap text-muted-foreground"
          >
            {" "}
            · now
          </span>
        ) : null}
      </span>
      <span className="sr-only">{`: ${words}`}</span>
    </>
  );
  const row = cn(
    "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1.5",
    shown && "bg-muted font-medium",
    step.state === "TO_DO" && !shown && "text-muted-foreground",
  );
  let item;
  if (locked) {
    item = (
      <>
        <button
          type="button"
          aria-expanded={explained}
          aria-controls={hintId}
          className={cn(row, "hover:bg-muted")}
          onClick={() => {
            setExplained(!explained);
          }}
        >
          {content}
        </button>
        <div
          id={hintId}
          hidden={!explained}
          className="mt-1 ml-9 grid gap-1 rounded-lg bg-warning-soft px-3 py-2 text-warning"
        >
          <p>
            {step.needs.length === 1
              ? "This needs one thing first:"
              : `This needs ${String(step.needs.length)} things first:`}
          </p>
          <ul className="grid gap-1">
            {step.needs.map((need) => {
              const isCurrent = need.kind === task.kind;
              return (
                <li key={need.kind}>
                  <button
                    type="button"
                    className="min-h-8 text-left underline underline-offset-4"
                    onClick={() => {
                      onOpen(isCurrent ? undefined : need.kind);
                    }}
                  >
                    {need.title}
                  </button>
                  {isCurrent ? " (current step)" : null}
                </li>
              );
            })}
          </ul>
        </div>
      </>
    );
  } else if (step.section !== null || current) {
    item = (
      <button
        type="button"
        className={cn(row, "hover:bg-muted")}
        onClick={() => {
          onOpen(current ? undefined : step.kind);
        }}
      >
        {content}
      </button>
    );
  } else {
    item = <div className={row}>{content}</div>;
  }
  return (
    <li aria-current={step.state === "CURRENT" ? "step" : undefined}>{item}</li>
  );
}

function Marker({
  step,
  number,
}: Readonly<{ step: PreparationStep; number: number }>) {
  if (step.needs.length > 0) {
    return <Lock className="size-3" />;
  }
  if (step.state === "DONE") {
    return <Check className="size-3" strokeWidth={3} />;
  }
  return number;
}

/**
 * A step opened from the list while another is current: its form, the way
 * back, and once it is done, the way on.
 */
export function StepView({
  step,
  number,
  total,
  task,
  control,
  event,
  demoStreamUrl,
  hidden,
  onBack,
  onShowSetting,
}: Readonly<{
  step: PreparationStep;
  number: number;
  total: number;
  task: CurrentTask;
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string;
  /** Kept, with what was typed, while another step is shown. */
  hidden: boolean;
  onBack: () => void;
  onShowSetting: (section: string) => void;
}>) {
  // Done here, not before: say so, and offer the current step.
  const [doneBefore] = useState(step.state === "DONE");
  const finished = !doneBefore && step.state === "DONE";
  return (
    <section
      hidden={hidden}
      aria-labelledby={stepTitleId(step.kind)}
      className="grid min-w-0 gap-4 rounded-xl border bg-card p-4 shadow-sm sm:gap-5 sm:p-8 [&_button]:min-h-11 [&_input:not([type=checkbox]):not([type=radio])]:min-h-11"
    >
      <Button
        variant="link"
        className="h-auto justify-self-start px-0 text-left whitespace-normal"
        onClick={onBack}
      >
        <ArrowLeft aria-hidden="true" />
        Back to the current step: {task.title}
      </Button>
      <div className="grid gap-2">
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">
          Step {number} of {total}
        </p>
        <h3
          id={stepTitleId(step.kind)}
          tabIndex={-1}
          className="rounded-md text-2xl leading-tight font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-3xl"
        >
          {step.title}
        </h3>
        <p className="max-w-prose text-sm text-muted-foreground">
          {doneBefore
            ? "Done. What you save here applies at once; the current step stays where it is."
            : "You can do this now, before the current step, which stays where it is."}
        </p>
      </div>
      {finished ? (
        <div className="grid gap-2 rounded-lg bg-success-soft px-3.5 py-2.5 text-sm text-success">
          <p className="flex items-center gap-2 font-medium" role="status">
            <Check aria-hidden="true" className="size-4" strokeWidth={3} />
            Done: {step.title}.
          </p>
          {/* The current step is named in the way back above. */}
          <Button
            className="h-auto justify-self-start py-2 text-left whitespace-normal"
            onClick={onBack}
          >
            Continue with the current step
          </Button>
        </div>
      ) : null}
      <TaskAction
        kind={step.kind}
        control={control}
        event={event}
        demoStreamUrl={demoStreamUrl}
        onDirtyChange={ignore}
        onShowSetting={onShowSetting}
      />
    </section>
  );
}

function ignore() {
  // A step opened from the list never holds the current task back.
}
