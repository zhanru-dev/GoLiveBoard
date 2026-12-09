import type { EventStatus } from "@goliveboard/contracts";

export interface DemoStep {
  readonly id: string;
  readonly title: string;
  readonly what: string;
  readonly action: string;
  readonly href: string;
  readonly external?: boolean;
  readonly done: boolean;
}

export interface DemoProgress {
  /** The workspace's events; undefined until they have loaded. */
  readonly events:
    | readonly {
        id: string;
        slug: string;
        title: string;
        status: EventStatus;
      }[]
    | undefined;
  readonly openedLaunchControl: boolean;
  readonly tickedTask: boolean;
  readonly registered: boolean;
  readonly triaged: boolean;
  readonly openedReport: boolean;
}

/**
 * The statuses in which an event takes registrations, chat and questions:
 * the API's own rule (admission.ts), until the event has ended.
 */
const TAKING_PART: readonly EventStatus[] = ["CONFIGURING", "READY", "LIVE"];

/** The first step's action, naming the event it opens. */
function openAction(
  guided: { title: string; status: EventStatus } | undefined,
): string {
  if (guided === undefined) {
    return "Open it";
  }
  return guided.status === "CONFIGURING"
    ? `Continue preparing ${guided.title}`
    : `Open ${guided.title}`;
}

/**
 * Five things that show what GoLiveBoard does, in two minutes, using only
 * what the demo workspace allows (docs/design/learnability.md). Each step
 * points at the seeded event it needs: one being prepared, one that ended.
 *
 * The event being prepared is followed once it is ready and while it is
 * live. Once it has ended, the steps that need it are not offered: their
 * links led to the events list, so "Open the public page" registered
 * nobody (the first-use recheck, December 2026). Starting the demo again
 * brings them back.
 */
export function demoGuideSteps(progress: DemoProgress): DemoStep[] {
  const events = progress.events ?? [];
  const guided = TAKING_PART.map((status) =>
    events.find((event) => event.status === status),
  ).find((event) => event !== undefined);
  const ended = events.find((event) => event.status === "COMPLETED");
  // Until the events have loaded, every step is offered and leads to the
  // list; then each leads to its event, or goes.
  const offered = guided !== undefined || progress.events === undefined;
  const launch = guided === undefined ? "/events" : `/events/${guided.id}`;
  const steps: (DemoStep | undefined)[] = [
    {
      id: "launch-control",
      title: "Open an event's Launch Control",
      what: "See its readiness score and what blocks it.",
      // Named, so a phone's folded guide says where it leads (the first-use
      // report, December 2026: the event was 875 px down the page).
      action: openAction(guided),
      href: launch,
      done: progress.openedLaunchControl,
    },
    offered
      ? {
          id: "task",
          title: "Clear a blocker",
          what: "Tick the open critical check in the checklist and watch the score rise.",
          action: "Go to the checklist",
          href: guided === undefined ? "/events" : `${launch}#runbook`,
          done: progress.tickedTask,
        }
      : undefined,
    offered
      ? {
          id: "register",
          title: "Register as an attendee",
          what: "Use the public page with any address; the confirmation arrives in the demo inbox, not by email.",
          action: "Open the public page",
          href: guided === undefined ? "/events" : `/e/${guided.slug}`,
          external: guided !== undefined,
          done: progress.registered,
        }
      : undefined,
    offered
      ? {
          id: "triage",
          title: "Let AI sort the questions",
          what: "In Chat and Q&A, suggest groups: duplicates are merged and urgent ones flagged.",
          action: "Go to Chat and Q&A",
          // While live, Launch Control sends this on to the operations room.
          href: guided === undefined ? "/events" : `${launch}#live-interaction`,
          done: progress.triaged,
        }
      : undefined,
    {
      id: "report",
      title: "Read last week's report",
      what: "The audience over time and the incidents of an event that has ended.",
      action: "Open the report",
      href: ended === undefined ? "/events" : `/events/${ended.id}/report`,
      done: progress.openedReport,
    },
  ];
  return steps.filter((step) => step !== undefined);
}
