"use client";

import type {
  CurrentTask,
  CurrentTaskKind,
  EventDetail,
  EventStatus,
  NextAction,
  PreparationStep,
  TaskWaiting,
} from "@goliveboard/contracts";
import { cn } from "cn";
import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import Link from "next/link";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

import { formatInZone } from "@/lib/time";
import { toast } from "sonner";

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
  score,
  improvements = [],
  event,
  move,
  canEdit,
  unavailable = false,
  held,
  onShowLatest,
  onShowSetting,
  children,
}: Readonly<{
  task: CurrentTask;
  steps: readonly PreparationStep[];
  /** The readiness score, to say how much a finished task raised it. */
  score: number;
  /** What would still raise the score, shown when only improvements are left. */
  improvements?: readonly NextAction[];
  event: EventDetail;
  move: Move;
  canEdit: boolean;
  /**
   * The task the event has moved on to, while this one is kept because its
   * form holds unsaved input.
   */
  held?: CurrentTask;
  unavailable?: boolean;
  /** Drops the unsaved input and shows the latest task. */
  onShowLatest?: () => void;
  /** Opens All settings at a section. */
  onShowSetting?: (section: string) => void;
  /** What the task needs: its form, upload or checks (task-actions.tsx). */
  children?: ReactNode;
}>) {
  const { done, announcement } = useProgress(task, steps, event, score);
  const to = offeredMove(task, event, canEdit);
  const firstVideoCheck =
    task.kind === "CONFIRM_STREAM" && event.streamUrl === null && task.canAct;
  const waitingForStart = task.kind === "WAIT_FOR_START";
  let guidance = task.reason;
  const starting = task.kind === "START_CONFIGURING";
  if (starting) {
    guidance = "Start configuring to see your first preparation task.";
  } else if (waitingForStart) {
    guidance =
      "Preparation is complete. A Manager or Owner can start the broadcast when the time comes.";
  } else if (firstVideoCheck) {
    guidance = "Check that your audience will be able to watch the broadcast.";
  }
  const card = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const engagedRef = useRef(false);
  useFocusOnChange(task.kind, card, title, engagedRef);
  const compactStart = starting && to !== undefined;
  const uploadingSlate = task.kind === "UPLOAD_HOLDING_SLATE" && task.canAct;
  const editor = (
    <fieldset disabled={unavailable || held !== undefined} className="min-w-0">
      {children}
    </fieldset>
  );
  const taskTitle = (
    <h3
      ref={title}
      tabIndex={-1}
      className="rounded-md text-2xl leading-tight font-semibold tracking-tight sm:text-3xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {task.title}
    </h3>
  );
  return (
    <section
      ref={card}
      onClickCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('button,input[type="checkbox"]')
        )
          engagedRef.current = true;
      }}
      onChangeCapture={(event) => {
        if (
          event.target instanceof HTMLInputElement &&
          event.target.type === "file"
        )
          engagedRef.current = true;
      }}
      aria-labelledby="current-task-heading"
      className={cn(
        "grid min-w-0 gap-4 rounded-xl border bg-card p-4 shadow-sm sm:gap-5 sm:p-8 [&_button]:min-h-11 [&_input:not([type=checkbox]):not([type=radio])]:min-h-11",
        compactStart &&
          "max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none",
      )}
    >
      {held === undefined ? null : (
        <Held held={held} onShowLatest={onShowLatest} />
      )}
      {done && !uploadingSlate ? <Done done={done} /> : null}
      <div className="grid gap-2">
        <h2
          id="current-task-heading"
          className={cn(
            "text-sm font-semibold tracking-wide text-primary uppercase",
            compactStart && "max-sm:sr-only",
          )}
        >
          What to do now
        </h2>
        {starting && (
          <div className={cn("grid gap-2", compactStart && "max-sm:sr-only")}>
            {taskTitle}
            <p className="text-sm">{guidance}</p>
          </div>
        )}
        {uploadingSlate && (
          <>
            {taskTitle}
            {editor}
            {done && <Done done={done} />}
          </>
        )}
        {starting && <Action task={task} event={event} move={move} to={to} />}
        <div className="flex flex-wrap items-start gap-x-4 text-sm sm:gap-x-6">
          {steps.length === 0 ? null : <Plan steps={steps} />}
          {event.status !== "DRAFT" && held === undefined && !unavailable ? (
            <a
              href="#readiness-heading"
              className="inline-flex min-h-11 items-center gap-1 font-medium text-primary underline decoration-primary/40 underline-offset-4"
              onClick={(click) => {
                if (onShowSetting !== undefined) {
                  click.preventDefault();
                  onShowSetting("readiness-heading");
                }
              }}
            >
              Readiness <span className="figures">{score}/100</span>
            </a>
          ) : null}
        </div>
        {!starting && !uploadingSlate && taskTitle}
        {!starting &&
          !uploadingSlate &&
          (task.waiting === null ? (
            <p className="max-w-prose text-sm leading-relaxed">{guidance}</p>
          ) : (
            <Waiting waiting={task.waiting} />
          ))}
        {waitingForStart ? (
          <p className="font-semibold">
            Return{" "}
            {formatInZone(
              new Date(Date.parse(event.startsAt) - 60 * 60_000).toISOString(),
              event.timeZone,
            )}
          </p>
        ) : null}
        {task.outcome === "" ||
        task.waiting !== null ||
        firstVideoCheck ||
        uploadingSlate ||
        starting ||
        waitingForStart ? null : (
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            <strong className="font-medium">Then:</strong> {task.outcome}
          </p>
        )}
        {task.canAct ? null : (
          <HandOff task={task} event={event} guidance={guidance} />
        )}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
      {!starting && <Action task={task} event={event} move={move} to={to} />}
      {task.kind === "MARK_READY" && improvements.length > 0 ? (
        <Improvements
          improvements={improvements}
          onShowSetting={onShowSetting}
        />
      ) : null}
      {!uploadingSlate && editor}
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
            className={
              task.kind === "START_CONFIGURING" ? "max-sm:w-full" : undefined
            }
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
        className={cn(buttonVariants(), "min-h-11")}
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
  onShowSetting,
}: Readonly<{
  improvements: readonly NextAction[];
  onShowSetting?: (section: string) => void;
}>) {
  return (
    <div className="grid gap-1.5 text-sm">
      <h3 className="font-medium">Optional, now or later</h3>
      <ul className="grid list-disc gap-1 pl-5">
        {improvements.map((improvement) => (
          <li key={improvement.criterion}>
            <a
              href={`#${SECTION_IDS[improvement.section]}`}
              className="text-primary underline-offset-4 hover:underline"
              onClick={(click) => {
                if (onShowSetting !== undefined) {
                  click.preventDefault();
                  onShowSetting(SECTION_IDS[improvement.section]);
                }
              }}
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

function Plan({ steps }: Readonly<{ steps: readonly PreparationStep[] }>) {
  const index = steps.findIndex((step) => step.state === "CURRENT");
  return (
    <details className="min-w-0 text-sm">
      <summary className="w-fit cursor-pointer py-3 font-medium">
        View plan ·{" "}
        {index < 0
          ? `${String(steps.filter((s) => s.state === "DONE").length)} of ${String(steps.length)} complete`
          : `Step ${String(index + 1)} of ${String(steps.length)}`}
      </summary>
      <Steps steps={steps} />
    </details>
  );
}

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

interface Finished {
  readonly title: string;
  readonly from: number;
  readonly to: number;
}

/**
 * What the last task change did, kept in view until the next one (the
 * independent review: the card jumped to the next task and left the user
 * unsure whether the last one had worked), and what a screen reader hears.
 * Only a task that is now done counts as done: a stream check gone stale
 * also changes the task, and that is no achievement.
 */
function useProgress(
  task: CurrentTask,
  steps: readonly PreparationStep[],
  event: EventDetail,
  score: number,
): { done: Finished | undefined; announcement: string } {
  const [seen, setSeen] = useState({
    kind: task.kind,
    title: task.title,
    score,
  });
  const [done, setDone] = useState<Finished | undefined>();
  const [announcement, setAnnouncement] = useState("");
  if (seen.kind !== task.kind) {
    const finished =
      steps.some(({ kind, state }) => kind === seen.kind && state === "DONE") ||
      MOVES[seen.kind] === event.status;
    const next: Finished | undefined = finished
      ? { title: seen.title, from: seen.score, to: score }
      : undefined;
    setSeen({ kind: task.kind, title: task.title, score });
    setDone(next);
    setAnnouncement(
      `${next === undefined ? "" : `${doneText(next)} `}Next: ${task.title}`,
    );
  } else if (seen.score !== score) {
    setSeen({ ...seen, score });
  }
  return { done, announcement };
}

function doneText({ title, from, to }: Finished): string {
  return from === to
    ? `Done: ${title}.`
    : `Done: ${title}. Readiness ${String(from)} → ${String(to)}.`;
}

/**
 * The event moved on elsewhere (a colleague, another tab) while this
 * task's form holds unsaved input: say so, and keep the input until the
 * user lets it go.
 */
function Held({
  held,
  onShowLatest,
}: Readonly<{ held: CurrentTask; onShowLatest?: () => void }>) {
  return (
    <div
      role="status"
      className="grid gap-2 rounded-lg bg-warning-soft px-3.5 py-2.5 text-sm text-warning"
    >
      <p>
        This event has changed elsewhere: the next task is now &ldquo;
        {held.title}&rdquo;. What you typed below is kept until you leave it.
      </p>
      {onShowLatest === undefined ? null : (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={onShowLatest}
        >
          Discard it and show the latest
        </Button>
      )}
    </div>
  );
}

/**
 * A task the viewer may not do: who to ask, and the task in words to send
 * them (independent review, December 2026: an Analyst was told only that
 * it was not theirs).
 */
function HandOff({
  task,
  event,
  guidance,
}: Readonly<{ task: CurrentTask; event: EventDetail; guidance: string }>) {
  const owner = event.owner?.name;
  return (
    <div className="grid gap-2 text-sm text-muted-foreground">
      <p>
        This is for a Manager or Owner of the workspace to do.{" "}
        {owner === undefined
          ? "Nobody owns this event yet: ask a Manager or Owner."
          : `${owner} owns this event.`}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() => {
          void navigator.clipboard
            .writeText(
              `${event.title}: ${task.title}. ${guidance} ${window.location.href}`,
            )
            .then(
              () => toast.success("The task is copied, ready to send."),
              () => toast.error("Could not copy the task."),
            );
        }}
      >
        Copy the task to send
      </Button>
    </div>
  );
}

function Done({ done }: Readonly<{ done: Finished }>) {
  return (
    <p className="flex items-center gap-2 rounded-lg bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success">
      <Check aria-hidden="true" className="size-4" strokeWidth={3} />
      {doneText(done)}
    </p>
  );
}

/**
 * When the task changes after the user acted in the card (or the element
 * they were on went away with the old task), focus moves to the new task,
 * so the next Tab continues there instead of from the top of the page. A
 * change while they are working elsewhere is only announced.
 */
function useFocusOnChange(
  kind: CurrentTaskKind,
  card: RefObject<HTMLElement | null>,
  title: RefObject<HTMLHeadingElement | null>,
  engagedRef: RefObject<boolean>,
) {
  const shown = useRef(kind);
  // Where focus last was: a control that goes away (or is disabled while
  // it saves) leaves focus on the page itself, which says nothing about
  // whether the user was working in the card or elsewhere.
  const lastInCard = useRef(false);
  useEffect(() => {
    const follow = (event: FocusEvent) => {
      lastInCard.current =
        event.target instanceof Node &&
        card.current?.contains(event.target) === true;
    };
    document.addEventListener("focusin", follow);
    return () => {
      document.removeEventListener("focusin", follow);
    };
  }, [card]);
  useEffect(() => {
    if (shown.current === kind) {
      return;
    }
    shown.current = kind;
    const active = document.activeElement;
    const lost = active === null || active === document.body;
    if (
      engagedRef.current &&
      (card.current?.contains(active) === true || (lost && lastInCard.current))
    ) {
      title.current?.focus();
    }
    engagedRef.current = false;
  }, [kind, card, title, engagedRef]);
}

/** Says what the system is doing for the task, for as long as it does. */
function Waiting({ waiting }: Readonly<{ waiting: TaskWaiting }>) {
  return (
    <p
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm",
        waiting.stuck ? "bg-warning-soft text-warning" : "bg-muted",
      )}
    >
      {waiting.stuck ? (
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      ) : (
        <LoaderCircle
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none"
        />
      )}
      <span>
        {waiting.stuck
          ? `${waiting.what} is taking longer than it should: there is no result after a minute. Check again, or come back later: the result appears here.`
          : `${waiting.what}… This usually takes under half a minute. You can leave this page: the result appears here.`}
      </span>
    </p>
  );
}
