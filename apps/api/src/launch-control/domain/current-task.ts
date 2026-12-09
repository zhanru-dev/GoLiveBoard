import type {
  CurrentTask,
  CurrentTaskKind,
  EventStatus,
  PreparationStep,
  ReadinessCriterion,
  ReadinessSection,
  StepNeed,
} from "@goliveboard/contracts";

import type { ReadinessAssessment } from "./readiness.js";

/**
 * Going live is offered from an hour before the start: when stream checks
 * begin (streams/domain/stream-schedule.ts), so the stream can be current.
 */
const GO_LIVE_FROM_MS = 60 * 60_000;

/**
 * A requested stream check normally lands within half a minute (the probe
 * times out sooner); after this long, something is wrong (the worker is
 * down, say) and the user should hear so rather than wait.
 */
export const STREAM_CHECK_STUCK_AFTER_MS = 60_000;

interface Preparation {
  readonly criterion: ReadinessCriterion;
  readonly kind: CurrentTaskKind;
  readonly section: ReadinessSection;
  readonly title: string;
  readonly why: string;
  readonly outcome: string;
}

/**
 * The hard blockers, in the order a person clears them: who may come, the
 * stream, what attendees see first, then the team's critical checks.
 */
const PREPARATION: readonly Preparation[] = [
  {
    criterion: "ACCESS_POLICY",
    kind: "SET_ACCESS_POLICY",
    section: "ACCESS_POLICY",
    title: "Decide who can attend",
    why: "Nobody can register until you choose: anyone with the link, people at certain email domains, or invited people only.",
    outcome: "The public page opens for registration.",
  },
  {
    criterion: "STREAM_REACHABLE",
    kind: "CONFIRM_STREAM",
    section: "STREAM",
    title: "Confirm the video stream",
    why: "The event cannot go live until a check of the stream has succeeded in the last 5 minutes.",
    outcome:
      "From an hour before the start, GoLiveBoard checks the stream every 30 seconds by itself.",
  },
  {
    criterion: "HOLDING_SLATE",
    kind: "UPLOAD_HOLDING_SLATE",
    section: "HOLDING_SLATE",
    title: "Add the image attendees see before the start",
    why: "Attendees see it on the watch page until the event goes live (the holding slate).",
    outcome: "The watch page shows it until you go live.",
  },
  {
    criterion: "CRITICAL_TASKS_DONE",
    kind: "FINISH_CRITICAL_TASKS",
    section: "RUNBOOK",
    title: "Finish the critical checks",
    why: "The event can be marked ready once its critical checks are done, or once the team confirms it needs none.",
    outcome: "Tick each one off as it is done.",
  },
];

const MARK_READY_TITLE = "Mark the event ready";

/**
 * Where the steps are shown: until the event ends. Once it has, nothing in
 * them changes what attendees see.
 */
const STEPS_SHOWN: ReadonlySet<EventStatus> = new Set([
  "DRAFT",
  "CONFIGURING",
  "READY",
  "LIVE",
]);

const START_TITLE = "Start preparing the event";

export interface CurrentTaskInput {
  readonly status: EventStatus;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly now: Date;
  /** Whether the viewer may change the event: a Manager or Owner, not archived. */
  readonly canEdit: boolean;
  readonly readiness: ReadinessAssessment;
  /** When a stream check was asked for that has not landed yet, if one was. */
  readonly streamCheckPendingSince: Date | null;
  /**
   * Whether the latest stream check succeeded but is older than going live
   * allows: stale, not failed.
   */
  readonly streamCheckStale: boolean;
}

export interface CurrentWork {
  readonly task: CurrentTask;
  readonly steps: PreparationStep[];
}

/**
 * The one thing to do next with an event, and until it ends, the
 * preparation steps and where it is in them (independent review, December
 * 2026: Launch Control showed every section at once and left the order to
 * the user). The steps stay once it is ready and while it is live, each
 * one click from its form (the owner's walkthrough, December 2026: after
 * the last step, a change meant searching All settings). Built from the
 * readiness assessment and the lifecycle, so a move it offers is never
 * refused. The web app offers no other step forward
 * (launch-control/event-header.tsx).
 */
export function currentTask(input: CurrentTaskInput): CurrentWork {
  // A ready event days ahead: its stream was checked when it was marked
  // ready, and checks begin again by themselves an hour before the start.
  // A check that has only gone stale meanwhile sends it nowhere (the
  // first-use report, December 2026: five minutes after Ready, the card
  // said going live was refused). Going live early checks first.
  const checksNotBegun =
    input.status === "READY" &&
    input.streamCheckStale &&
    input.now.getTime() < input.startsAt.getTime() - GO_LIVE_FROM_MS;
  const blocked = new Map(
    input.readiness.blockers
      .filter(
        ({ criterion }) =>
          !(checksNotBegun && criterion === "STREAM_REACHABLE"),
      )
      .map((blocker) => [blocker.criterion, blocker.evidence]),
  );
  const firstBlocked = PREPARATION.find(({ criterion }) =>
    blocked.has(criterion),
  );
  const task = withWaiting(taskFor(input, firstBlocked, blocked), input);
  if (!STEPS_SHOWN.has(input.status)) {
    return { task, steps: [] };
  }
  const state = (done: boolean, kind: CurrentTaskKind): StepState => {
    if (done) {
      return "DONE";
    }
    return task.kind === kind ? "CURRENT" : "TO_DO";
  };
  const steps: PreparationStep[] = [
    // The preparation steps do not depend on each other: any of them can be
    // opened and changed at any time, so none is locked.
    ...PREPARATION.map(
      ({ criterion, kind, title, section }): PreparationStep => ({
        kind,
        title,
        state: state(!blocked.has(criterion), kind),
        section,
        needs: [],
      }),
    ),
    {
      kind: "MARK_READY",
      title: MARK_READY_TITLE,
      state: state(
        input.status === "READY" || input.status === "LIVE",
        "MARK_READY",
      ),
      section: null,
      needs: markReadyNeeds(input.status, blocked),
    },
  ];
  return { task, steps };
}

/**
 * What marking the event ready waits for: a draft is prepared first, and
 * every blocker cleared. A ready event has done it already.
 */
function markReadyNeeds(
  status: EventStatus,
  blocked: ReadonlyMap<ReadinessCriterion, string>,
): StepNeed[] {
  if (status !== "DRAFT" && status !== "CONFIGURING") {
    return [];
  }
  const clear = PREPARATION.filter(({ criterion }) =>
    blocked.has(criterion),
  ).map(({ kind, title }): StepNeed => ({ kind, title }));
  return status === "DRAFT"
    ? [{ kind: "START_CONFIGURING", title: START_TITLE }, ...clear]
    : clear;
}

type StepState = PreparationStep["state"];

/**
 * Says the stream is being checked, while a check asked for is under way:
 * to confirm the stream, or before going live early.
 */
function withWaiting(task: CurrentTask, input: CurrentTaskInput): CurrentTask {
  const since = input.streamCheckPendingSince;
  if (
    (task.kind !== "CONFIRM_STREAM" && task.kind !== "WAIT_FOR_START") ||
    since === null
  ) {
    return task;
  }
  return {
    ...task,
    waiting: {
      what: "Checking the stream",
      since: since.toISOString(),
      stuck:
        input.now.getTime() - since.getTime() > STREAM_CHECK_STUCK_AFTER_MS,
    },
  };
}

function taskFor(
  input: CurrentTaskInput,
  firstBlocked: Preparation | undefined,
  blocked: ReadonlyMap<ReadinessCriterion, string>,
): CurrentTask {
  const act = (
    kind: CurrentTaskKind,
    title: string,
    reason: string,
    outcome: string,
    section: ReadinessSection | null = null,
  ): CurrentTask => ({
    kind,
    title,
    reason,
    outcome,
    canAct: input.canEdit,
    section,
    waiting: null,
  });
  const see = (
    kind: CurrentTaskKind,
    title: string,
    reason: string,
    outcome: string,
  ): CurrentTask => ({
    kind,
    title,
    reason,
    outcome,
    canAct: true,
    section: null,
    waiting: null,
  });
  const clear = (step: Preparation, prefix = ""): CurrentTask =>
    act(
      step.kind,
      step.title,
      `${prefix}${blocked.get(step.criterion) ?? ""} ${step.why}`.trim(),
      step.outcome,
      step.section,
    );

  switch (input.status) {
    case "DRAFT":
      return act(
        "START_CONFIGURING",
        START_TITLE,
        "A draft is not scored yet: preparing it turns on the readiness score and shows what blocks going live.",
        "Launch Control then hands you each step in turn.",
      );
    case "CONFIGURING": {
      if (firstBlocked !== undefined) {
        return clear(firstBlocked);
      }
      const left = 100 - input.readiness.score;
      return act(
        "MARK_READY",
        MARK_READY_TITLE,
        left === 0
          ? "Every check passes."
          : `Nothing blocks it. The ${String(left)} points left are improvements, not requirements.`,
        "Your team sees the event is ready. Attendees see no change until you go live.",
      );
    }
    case "READY": {
      if (firstBlocked !== undefined) {
        return clear(
          firstBlocked,
          "Going live is refused until this is fixed. ",
        );
      }
      if (input.now.getTime() < input.startsAt.getTime() - GO_LIVE_FROM_MS) {
        return see(
          "WAIT_FOR_START",
          "Ready: nothing to do until an hour before the start",
          "Stream checks begin an hour before the event; going live is the next step after that. It does not go live by itself: you press Go live.",
          "Come back then to go live when the stream starts.",
        );
      }
      return act(
        "GO_LIVE",
        "Go live when the stream starts",
        "Until then attendees see the holding slate.",
        "Attendees see the stream, and the operations room follows the audience and any incident.",
      );
    }
    case "LIVE":
      if (input.now.getTime() >= input.endsAt.getTime()) {
        return act(
          "COMPLETE_EVENT",
          "Complete the event: it has reached its end time",
          "Completing it closes chat and Q&A and fixes the report's audience figures.",
          "The report becomes available.",
        );
      }
      return see(
        "RUN_LIVE",
        "Run the event from the operations room",
        "It shows the stream, the audience, chat and incidents as they happen.",
        "Complete the event here when it ends.",
      );
    case "COMPLETED":
      return see(
        "READ_REPORT",
        "Read the report",
        "The audience over time, the registrations, the interaction and any incidents.",
        "Download it as CSV, or archive the event when you no longer need it here.",
      );
    case "ARCHIVED":
      return see(
        "NOTHING",
        "Nothing to do: the event is archived",
        "Archived events cannot change. The report stays available.",
        "",
      );
    case "CANCELLED":
      return see(
        "NOTHING",
        "Nothing to do: the event was cancelled",
        "A cancelled event cannot go live.",
        "",
      );
    default:
      return input.status satisfies never;
  }
}
