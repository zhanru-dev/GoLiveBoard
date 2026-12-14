"use client";

import type {
  CurrentTask,
  CurrentTaskKind,
  EventDetail,
  PreparationStep,
} from "@goliveboard/contracts";
import { cn } from "cn";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Lock,
  type LucideIcon,
} from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";

import { RecentChecks } from "./stream-section";
import { TaskAction } from "./task-actions";
import type { LaunchControl } from "./use-launch-control";

const STATE_WORDS: Readonly<Record<PreparationStep["state"], string>> = {
  DONE: "done",
  CURRENT: "now",
  TO_DO: "to do",
};

/**
 * What saving a step does once the event is live: it reaches attendees at
 * once, so say how before they save.
 */
const WHILE_LIVE: Partial<Record<CurrentTaskKind, string>> = {
  SET_ACCESS_POLICY:
    "The event is live: a stricter rule disconnects the attendees it no longer admits, at once.",
  CONFIRM_STREAM:
    "The event is live: attendees move to a new link within seconds.",
  UPLOAD_HOLDING_SLATE:
    "The event is live: attendees see this image whenever the stream is put on hold.",
  FINISH_CRITICAL_TASKS:
    "The event is live, so the checklist is locked: it records what was confirmed before.",
};

/** The id of a step's title in the editor, to move focus there. */
export function stepTitleId(kind: CurrentTaskKind): string {
  return `step-title-${kind}`;
}

/** What a step's row says under its title (the design package's rail). */
const STATE_LINES: Readonly<Record<PreparationStep["state"], string>> = {
  DONE: "Complete",
  CURRENT: "Current task",
  TO_DO: "To do",
};

/** A setting in the rail's second group: it opens in the editor. */
export interface SettingLink {
  readonly id: string;
  readonly label: string;
  /** Under the label, for sighted users; the label alone names the row. */
  readonly line: string;
  readonly icon: LucideIcon;
  /** Set when the setting is on another page (the operations room). */
  readonly href?: string;
}

/**
 * Every preparation step, each a click away (the owner's walkthrough,
 * December 2026: the card only moved forward, and a finished step could be
 * changed only under All settings, which nothing pointed to), then every
 * other setting (the design package's rail, which replaced All settings).
 * A step done with a form opens in the editor beside the list; a locked
 * step says, here in the list, what it still needs, and leaves the editor
 * as it is. On a phone the list folds into one line.
 */
export function StepList({
  steps,
  task,
  viewing,
  onOpen,
  settings = [],
  setting,
  onOpenSetting,
}: Readonly<{
  steps: readonly PreparationStep[];
  /**
   * The current task, which the editor shows unless a step is open; unknown
   * when it could not be loaded, and then no step is listed.
   */
  task: CurrentTask | undefined;
  /** The step open in the editor instead of the current task, if any. */
  viewing: CurrentTaskKind | undefined;
  /** Opens a step in the editor; undefined goes back to the current task. */
  onOpen: (kind: CurrentTaskKind | undefined) => void;
  settings?: readonly SettingLink[];
  /** The setting open in the editor, if any. */
  setting?: string;
  onOpenSetting?: (id: string) => void;
}>) {
  const [unfolded, setUnfolded] = useState(false);
  const listId = useId();
  const index = steps.findIndex(({ state }) => state === "CURRENT");
  const done = steps.filter(({ state }) => state === "DONE").length;
  const open = settings.find(({ id }) => id === setting);
  let summary =
    index < 0
      ? `${String(done)} of ${String(steps.length)} steps done`
      : `Step ${String(index + 1)} of ${String(steps.length)}: ${steps[index]?.title ?? ""}`;
  if (open !== undefined) {
    summary = `Event settings: ${open.label}`;
  }
  const openStep = (kind: CurrentTaskKind | undefined) => {
    setUnfolded(false);
    onOpen(kind);
  };
  return (
    // One column that may be narrower than its content: the folded line
    // shortens (with an ellipsis) instead of widening the page.
    <div className="grid min-w-0 grid-cols-1 gap-2 text-sm lg:sticky lg:top-4">
      <button
        type="button"
        aria-expanded={unfolded}
        aria-controls={listId}
        className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg border bg-card px-3 text-left font-[650] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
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
      <div
        id={listId}
        className={cn(
          "overflow-hidden rounded-lg border bg-card",
          !unfolded && "max-lg:hidden",
        )}
      >
        {steps.length === 0 || task === undefined ? null : (
          <nav aria-label="Preparation steps">
            <div className="grid gap-0.5 border-b px-5 pt-4 pb-3">
              <h2 className="eyebrow text-muted-foreground">Preparation</h2>
              <p className="text-xs text-muted-foreground">
                {done} of {steps.length} steps done
              </p>
            </div>
            <ol>
              {steps.map((step, number) => (
                <Step
                  key={step.kind}
                  step={step}
                  number={number + 1}
                  task={task}
                  shown={
                    open === undefined &&
                    (viewing === undefined
                      ? step.kind === task.kind
                      : step.kind === viewing)
                  }
                  onOpen={openStep}
                />
              ))}
            </ol>
          </nav>
        )}
        {settings.length === 0 ? null : (
          <nav aria-label="Event settings">
            <h2 className="eyebrow border-b bg-canvas px-4 py-2.5 text-muted-foreground">
              Event settings
            </h2>
            <ul>
              {settings.map((each) => (
                <li key={each.id} className="border-b last:border-b-0">
                  <SettingRow
                    setting={each}
                    shown={each.id === setting}
                    onOpen={() => {
                      setUnfolded(false);
                      onOpenSetting?.(each.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}

/** A rail row's look: the design package's, with the current one marked. */
function rowClass(shown: boolean, muted = false) {
  return cn(
    "flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors outline-none hover:bg-canvas focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
    shown && "bg-accent shadow-[inset_3px_0_0_var(--primary)] hover:bg-accent",
    muted && !shown && "text-muted-foreground",
  );
}

function SettingRow({
  setting,
  shown,
  onOpen,
}: Readonly<{ setting: SettingLink; shown: boolean; onOpen: () => void }>) {
  const Icon = setting.icon;
  const content = (
    <>
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-[5px] border bg-canvas text-muted-foreground"
      >
        <Icon className="size-3.5" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="font-[650] break-words">{setting.label}</span>
        <span aria-hidden="true" className="text-xs text-muted-foreground">
          {setting.line}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
    </>
  );
  if (setting.href !== undefined) {
    return (
      <a href={setting.href} className={rowClass(false)}>
        {content}
      </a>
    );
  }
  return (
    <button
      type="button"
      aria-current={shown ? "true" : undefined}
      className={rowClass(shown)}
      onClick={onOpen}
    >
      {content}
    </button>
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
          "figures flex size-6 shrink-0 items-center justify-center rounded-[5px] text-[11px] font-bold",
          step.state === "DONE" && "bg-success-soft text-success",
          step.state === "CURRENT" && "bg-warning-soft text-warning",
          step.state === "TO_DO" && "border bg-canvas text-muted-foreground",
        )}
      >
        <Marker step={step} number={number} />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="font-[650] break-words">{step.title}</span>
        <span aria-hidden="true" className="text-xs text-muted-foreground">
          {locked ? "Locked" : STATE_LINES[step.state]}
        </span>
      </span>
      <span className="sr-only">{`: ${words}`}</span>
      {step.section !== null || current || locked ? (
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            locked && explained && "rotate-90",
          )}
        />
      ) : null}
    </>
  );
  const row = rowClass(shown, step.state === "TO_DO");
  let item;
  if (locked) {
    item = (
      <>
        <button
          type="button"
          aria-expanded={explained}
          aria-controls={hintId}
          className={row}
          onClick={() => {
            setExplained(!explained);
          }}
        >
          {content}
        </button>
        <div
          id={hintId}
          hidden={!explained}
          className="mx-4 mb-3 grid gap-1 rounded-[6px] bg-warning-soft px-3 py-2 text-warning"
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
        className={row}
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
    <li
      aria-current={step.state === "CURRENT" ? "step" : undefined}
      className="border-b last:border-b-0"
    >
      {item}
    </li>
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
 * A step opened from the list while another is current, or once the steps
 * are done: its form, what saving it does now, the way back, and once it
 * is done, the way on.
 */
export function StepView({
  step,
  number,
  total,
  task,
  taskIsStep,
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
  /** Whether the current task is one of the steps, not a move or a wait. */
  taskIsStep: boolean;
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
  const back = taskIsStep
    ? `Back to the current step: ${task.title}`
    : `Back to what to do now: ${task.title}`;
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
        {back}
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
          {stepNote(step.kind, event.status === "LIVE", doneBefore, taskIsStep)}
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
            {taskIsStep
              ? "Continue with the current step"
              : "Back to what to do now"}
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
      {/* Here rather than under All settings, with the stream's form. */}
      {step.kind === "CONFIRM_STREAM" && !hidden ? (
        <RecentChecks control={control} event={event} />
      ) : null}
    </section>
  );
}

/** What saving an opened step does, and to the current step. */
function stepNote(
  kind: CurrentTaskKind,
  live: boolean,
  doneBefore: boolean,
  taskIsStep: boolean,
): string {
  const whileLive = live ? WHILE_LIVE[kind] : undefined;
  if (whileLive !== undefined) {
    return whileLive;
  }
  if (doneBefore) {
    return taskIsStep
      ? "Done. What you save here applies at once; the current step stays where it is."
      : "Done. What you save here applies at once.";
  }
  return taskIsStep
    ? "You can do this now, before the current step, which stays where it is."
    : "You can do this now.";
}

function ignore() {
  // A step opened from the list never holds the current task back.
}
