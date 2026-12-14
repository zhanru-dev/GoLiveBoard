"use client";

import type {
  CurrentTaskKind,
  EventDetail,
  PreparationStep,
  Readiness,
  ReadinessSection,
} from "@goliveboard/contracts";
import {
  ArrowLeft,
  History,
  Image,
  ListChecks,
  MessagesSquare,
  Settings2,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ApiError } from "@/lib/api";
import { goTo } from "@/lib/navigation";

import { remember } from "../onboarding/visits";

import { AccessPolicySection } from "./access-policy-section";
import { AudienceSection } from "./audience-section";
import {
  DetailsSection,
  EVENT_TIMES_ID,
  timeChangeable,
} from "./details-section";
import { EventHeader } from "./event-header";
import { TestStreamProvider } from "./test-stream";
import { HoldingSlateSection } from "./holding-slate-section";
import { LiveSection } from "./live-section";
import { READINESS_HEADING_ID, ReadinessCard } from "./readiness-card";
import { SECTION_IDS, useReadiness } from "./readiness-panel";
import { RunbookSection } from "./runbook-section";
import { ShareWithAttendees } from "./share-with-attendees";
import { type SettingLink, StepList, StepView, stepTitleId } from "./step-list";
import { StreamSection } from "./stream-section";
import { TaskAction } from "./task-actions";
import { CURRENT_TASK_TITLE_ID, TaskCard, TaskMove } from "./task-card";
import { type LaunchControl, useLaunchControl } from "./use-launch-control";
import { useGoLiveNow } from "./use-go-live-now";
import { useMove } from "./use-move";
import { ErrorBoundary } from "@/components/error-boundary";
import { Button } from "@/components/ui/button";

import { EventLifecycle } from "../events/event-lifecycle";

/**
 * Launch Control (FR-LC-1 to FR-LC-4): what to do now, with only what that
 * needs, and every step beside it; the score and its evidence; and every
 * other setting, one click away.
 */
export function LaunchControlPage({
  eventId,
  demoStreamUrl,
}: Readonly<{
  eventId: string;
  /**
   * The deployment's test stream (DEMO_STREAM_URL): the one stream the demo
   * workspace may use, and one any other may try (test-stream.tsx).
   */
  demoStreamUrl?: string;
}>) {
  const control = useLaunchControl(eventId);
  const { event, workspaceId } = control;
  // For the demo guide: this browser has opened a Launch Control.
  useEffect(() => {
    remember(workspaceId, "launch-control");
  }, [workspaceId]);

  if (event.isPending) {
    return <p role="status">Loading the event…</p>;
  }
  if (event.isError) {
    const missing =
      event.error instanceof ApiError && event.error.problem.status === 404;
    return (
      <p role="alert">
        {missing ? "This event was not found." : "Could not load the event."}
      </p>
    );
  }
  return (
    <TestStreamProvider url={demoStreamUrl}>
      <Loaded
        control={control}
        event={event.data}
        demoStreamUrl={demoStreamUrl}
      />
    </TestStreamProvider>
  );
}

/**
 * The settings a step's form covers whole: while the steps are shown, these
 * open as their step, not under All settings (the owner's walkthrough,
 * December 2026: All settings held too much to read). The checklist covers
 * more than the critical checks, so it stays there.
 */
const IN_STEPS: ReadonlySet<ReadinessSection> = new Set([
  "ACCESS_POLICY",
  "STREAM",
  "HOLDING_SLATE",
]);

/** The setting each anchor is in, for links such as `#stream`. */
const PART_OF: Readonly<Record<string, string>> = {
  checklist: "runbook",
  runbook: "runbook",
  "access-policy": "access-policy",
  stream: "stream",
  "holding-slate": "holding-slate",
  audience: "audience",
  "live-interaction": "live",
  details: "details",
  [EVENT_TIMES_ID]: "details",
  timeline: "timeline",
};

/** The rail's rows for the settings, in its order, with what they say. */
const SETTING_ROWS: readonly Omit<SettingLink, "href">[] = [
  {
    id: "access-policy",
    label: "Registration",
    line: "Who can attend",
    icon: UserCheck,
  },
  { id: "stream", label: "Video", line: "The playback link", icon: Video },
  {
    id: "holding-slate",
    label: "Waiting image",
    line: "Before the start and on hold",
    icon: Image,
  },
  { id: "runbook", label: "Checklist", line: "Every check", icon: ListChecks },
  {
    id: "audience",
    label: "Audience",
    line: "Registrations and invitations",
    icon: Users,
  },
  {
    id: "live",
    label: "Interaction",
    line: "Chat, Q&A and polls",
    icon: MessagesSquare,
  },
  {
    id: "details",
    label: "Event details",
    line: "Title, times and owner",
    icon: Settings2,
  },
  {
    id: "timeline",
    label: "Event timeline",
    line: "From draft to archived",
    icon: History,
  },
];

/** The step whose form is the setting with this id, if one is shown. */
function stepFor(
  steps: readonly PreparationStep[],
  id: string,
): CurrentTaskKind | undefined {
  return steps.find(
    ({ section }) =>
      section !== null && IN_STEPS.has(section) && SECTION_IDS[section] === id,
  )?.kind;
}

function Loaded({
  control,
  event,
  demoStreamUrl,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string;
}>) {
  const readiness = useReadiness(control, event.id);
  // Going live checks the stream first when its last check is too old.
  const plainMove = useMove(control, event.id);
  const move = useGoLiveNow(control, event.id, readiness.data, plainMove);
  const [dirty, setDirty] = useState(false);
  const { shown, held, showLatest } = useHeldTask(readiness.data, dirty);
  const steps = useMemo(
    () => (readiness.isError ? [] : (shown?.steps ?? [])),
    [readiness.isError, shown],
  );
  const step = useOpenStep(steps, shown?.task.kind);
  const currentKind = shown?.task.kind;
  const cardRef = useRef<HTMLElement>(null);
  const [setting, setSetting] = useState<string>();
  // The anchor asked for (a link, the address's `#stream`), until the task
  // is known and it can be opened: as its step, or as a setting.
  const [asked, setAsked] = useState<{ id: string; at: number }>();
  const [target, setTarget] = useState<{ id: string; at: number }>();
  const showSetting = useCallback((id: string) => {
    setAsked({ id, at: Date.now() });
  }, []);
  useEffect(() => {
    const follow = () => {
      const hash = window.location.hash.slice(1);
      if (hash !== "") {
        showSetting(hash);
      }
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => {
      window.removeEventListener("hashchange", follow);
    };
  }, [showSetting]);
  const known = shown !== undefined || readiness.isError;
  // How a request opens, once the task is known; an object, like a hook's:
  // the effect below hands the request over when the task arrives.
  const requests = useMemo(
    () => ({
      open: (asked: { id: string; at: number }) => {
        setAsked(undefined);
        if (asked.id === READINESS_HEADING_ID) {
          const heading = document.getElementById(asked.id);
          heading?.scrollIntoView({ block: "start" });
          heading?.focus({ preventScroll: true });
          return;
        }
        const kind = stepFor(steps, PART_OF[asked.id] ?? asked.id);
        if (kind !== undefined) {
          setSetting(undefined);
          step.open(kind === currentKind ? undefined : kind);
          return;
        }
        const part = PART_OF[asked.id];
        if (part !== undefined) {
          setSetting(part);
          setTarget(asked);
        }
      },
    }),
    [steps, step, currentKind],
  );
  useEffect(() => {
    if (asked !== undefined && known) {
      requests.open(asked);
    }
  }, [asked, known, requests]);
  // Opened: scroll to what was asked for; a group of fields (the event's
  // times) gives its first field the focus.
  useEffect(() => {
    if (target === undefined) {
      return;
    }
    const element =
      document.getElementById(target.id) ??
      document.getElementById(SETTING_TITLE_ID);
    element?.scrollIntoView({ block: "start" });
    if (element?.dataset.focusFirst !== undefined) {
      element
        .querySelector<HTMLElement>("input, select, textarea")
        ?.focus({ preventScroll: true });
    } else {
      document.getElementById(SETTING_TITLE_ID)?.focus({ preventScroll: true });
    }
  }, [target]);
  const openStep = (kind: CurrentTaskKind | undefined) => {
    setSetting(undefined);
    step.open(kind);
  };
  const live = event.status === "LIVE";
  useLiveInteractionInOpsRoom(event);

  // Each part fails on its own: one that cannot render leaves the others
  // working (error-boundary.tsx).
  const parts: Readonly<Record<string, ReactNode>> = {
    runbook: (
      <ErrorBoundary what="the checklist">
        <RunbookSection control={control} event={event} />
      </ErrorBoundary>
    ),
    "access-policy": (
      <ErrorBoundary what="the access policy">
        <AccessPolicySection control={control} eventId={event.id} />
      </ErrorBoundary>
    ),
    stream: (
      <ErrorBoundary what="the stream">
        <StreamSection
          control={control}
          event={event}
          demoStreamUrl={demoStreamUrl}
        />
      </ErrorBoundary>
    ),
    "holding-slate": (
      <ErrorBoundary what="the holding slate">
        <HoldingSlateSection control={control} eventId={event.id} />
      </ErrorBoundary>
    ),
    audience: (
      <ErrorBoundary what="the audience">
        <AudienceSection control={control} event={event} />
      </ErrorBoundary>
    ),
    // While live, chat and Q&A are part of the work, not a setting.
    live: (
      <ErrorBoundary what="the live controls">
        <LiveSection control={control} event={event} />
      </ErrorBoundary>
    ),
    details: (
      <ErrorBoundary what="the event's details">
        <DetailsSection control={control} event={event} />
      </ErrorBoundary>
    ),
    timeline: (
      <section aria-labelledby="timeline" className="grid gap-3">
        <h2 id="timeline" className="type-h3">
          Event timeline
        </h2>
        <EventLifecycle status={event.status} />
      </section>
    ),
  };
  // A setting that is a step's form opens as that step, so it is not
  // listed twice; while live, chat and Q&A are in the operations room.
  const settings: SettingLink[] = SETTING_ROWS.filter(
    ({ id }) => stepFor(steps, id) === undefined,
  ).map((row) =>
    live && row.id === "live"
      ? { ...row, href: `/events/${event.id}/live` }
      : row,
  );
  const openSetting = settings.some(
    ({ id, href }) => id === setting && href === undefined,
  )
    ? setting
    : undefined;

  // Until readiness is known there is no task to hand over: say so, rather
  // than show the settings and then close them.
  if (readiness.isPending) {
    return (
      <div className="grid gap-6">
        <EventHeader control={control} event={event} move={move} />
        <p role="status">Loading what to do next…</p>
      </div>
    );
  }

  return (
    <div className="grid w-full min-w-0 gap-5">
      <EventHeader
        control={control}
        event={event}
        move={move}
        task={readiness.isError ? undefined : shown?.task}
        onChangeTime={
          control.canEdit && timeChangeable(event.status)
            ? () => {
                showSetting(EVENT_TIMES_ID);
              }
            : undefined
        }
      />
      {readiness.isError ? (
        <div role="alert">
          Could not load the current task.{" "}
          <button
            className="min-h-11 underline"
            onClick={() => void readiness.refetch()}
          >
            Try again
          </button>
        </div>
      ) : null}
      {shown === undefined || readiness.isError ? null : (
        <ErrorBoundary what="the readiness card">
          <ReadinessCard
            readiness={shown}
            event={event}
            cardRef={cardRef}
            action={
              held === undefined ? (
                <TaskMove
                  task={shown.task}
                  event={event}
                  move={move}
                  canEdit={control.canEdit}
                />
              ) : null
            }
          />
        </ErrorBoundary>
      )}
      <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-5">
        <ErrorBoundary what="the steps">
          <StepList
            steps={steps}
            task={shown?.task}
            viewing={step.viewing}
            onOpen={openStep}
            settings={settings}
            setting={openSetting}
            onOpenSetting={(id) => {
              setSetting(id);
              setTarget({ id: SETTING_TITLE_ID, at: Date.now() });
            }}
          />
        </ErrorBoundary>
        <div className="grid min-w-0 gap-4">
          {shown === undefined ? null : (
            <div
              hidden={step.viewing !== undefined || openSetting !== undefined}
              className="min-w-0"
            >
              {readiness.isError && !dirty ? null : (
                <ErrorBoundary what="the current task">
                  <TaskCard
                    task={shown.task}
                    steps={shown.steps}
                    score={shown.score}
                    improvements={shown.nextActions}
                    event={event}
                    canEdit={control.canEdit && !readiness.isError}
                    unavailable={readiness.isError}
                    held={held}
                    onShowLatest={showLatest}
                    onShowSetting={showSetting}
                    engagedBy={cardRef}
                  >
                    <TaskAction
                      kind={shown.task.kind}
                      control={control}
                      event={event}
                      demoStreamUrl={demoStreamUrl}
                      onDirtyChange={setDirty}
                      onShowSetting={showSetting}
                    />
                  </TaskCard>
                </ErrorBoundary>
              )}
            </div>
          )}
          {shown === undefined
            ? null
            : step.kept.map((kind) => {
                const index = steps.findIndex((each) => each.kind === kind);
                const kept = steps[index];
                return kept === undefined ? null : (
                  <ErrorBoundary key={kind} what="the step">
                    <StepView
                      step={kept}
                      number={index + 1}
                      total={steps.length}
                      task={shown.task}
                      taskIsStep={steps.some(
                        (each) => each.kind === shown.task.kind,
                      )}
                      control={control}
                      event={event}
                      demoStreamUrl={demoStreamUrl}
                      hidden={
                        kind !== step.viewing || openSetting !== undefined
                      }
                      onBack={() => {
                        openStep(undefined);
                      }}
                      onShowSetting={showSetting}
                    />
                  </ErrorBoundary>
                );
              })}
          {openSetting === undefined ? null : (
            <section
              aria-labelledby={SETTING_TITLE_ID}
              className="grid min-w-0 gap-4 rounded-lg border bg-card p-6 max-[560px]:p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id={SETTING_TITLE_ID}
                  tabIndex={-1}
                  className="eyebrow rounded-sm text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  Event settings ·{" "}
                  {settings.find(({ id }) => id === openSetting)?.label}
                </h2>
                {shown === undefined ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-auto text-left whitespace-normal"
                    onClick={() => {
                      openStep(undefined);
                    }}
                  >
                    <ArrowLeft aria-hidden="true" />
                    Back to what to do now
                  </Button>
                )}
              </div>
              {parts[openSetting]}
            </section>
          )}
          {shown === undefined ? null : (
            <Below
              event={event}
              share={
                <ShareWithAttendees
                  control={control}
                  event={event}
                  onShowAudience={() => {
                    showSetting("audience");
                  }}
                />
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** The id of the open setting's heading, which takes the focus. */
const SETTING_TITLE_ID = "setting-title";

/** Under the editor once the event is ready and while it is live: the attendees' link. */
function Below({
  event,
  share,
}: Readonly<{
  event: EventDetail;
  share: ReactNode;
}>) {
  return event.status === "READY" || event.status === "LIVE" ? share : null;
}

/**
 * The step open in the editor instead of the current task, if any, and the
 * steps opened so far: kept, hidden, with what was typed in them, until
 * they become the current task or stop being steps. Opening one (or going
 * back) moves focus to its title.
 */
function useOpenStep(
  steps: readonly PreparationStep[],
  current: CurrentTaskKind | undefined,
) {
  const [chosen, setChosen] = useState<CurrentTaskKind>();
  const [opened, setOpened] = useState<readonly CurrentTaskKind[]>([]);
  const [focusRequest, setFocusRequest] = useState(0);
  const focusPending = useRef(false);
  const openable = (kind: CurrentTaskKind) =>
    kind !== current &&
    steps.some((each) => each.kind === kind && each.section !== null);
  const viewing = chosen !== undefined && openable(chosen) ? chosen : undefined;
  const kept = opened.filter(openable);
  const open = useCallback((kind: CurrentTaskKind | undefined) => {
    setChosen(kind);
    if (kind !== undefined) {
      setOpened((before) =>
        before.includes(kind) ? before : [...before, kind],
      );
    }
    focusPending.current = true;
    setFocusRequest((count) => count + 1);
  }, []);
  const target =
    viewing === undefined ? CURRENT_TASK_TITLE_ID : stepTitleId(viewing);
  useEffect(() => {
    // Only when asked: a task changing by itself is the card's to announce.
    if (!focusPending.current) {
      return;
    }
    focusPending.current = false;
    document.getElementById(target)?.focus();
  }, [focusRequest, target]);
  return { viewing, kept, open };
}

/**
 * While the event is live, chat and Q&A are run from the operations room
 * (the owner's walkthrough, December 2026), so a link to them here (the
 * demo guide's, say) goes there.
 */
function useLiveInteractionInOpsRoom(event: EventDetail) {
  const router = useRouter();
  useEffect(() => {
    if (
      event.status === "LIVE" &&
      window.location.hash === "#live-interaction"
    ) {
      goTo(router, `/events/${event.id}/live`, { replace: true });
    }
  }, [event.status, event.id, router]);
}

/**
 * The readiness to show. It follows the latest, except that a new task
 * waits while the shown task's form holds unsaved input (independent
 * review, December 2026: when a colleague or another tab finished the task,
 * the form was replaced and what was typed was lost). `held` is the task
 * waiting; `showLatest` lets the input go.
 */
function useHeldTask(latest: Readiness | undefined, dirty: boolean) {
  const [shown, setShown] = useState(latest);
  const sameTask = shown !== undefined && shown.task.kind === latest?.task.kind;
  if (latest !== shown && latest !== undefined && (sameTask || !dirty)) {
    setShown(latest);
  }
  const showLatest = useCallback(() => {
    setShown(latest);
  }, [latest]);
  return {
    shown,
    held:
      latest !== undefined && !sameTask && shown !== undefined
        ? latest.task
        : undefined,
    showLatest,
  };
}
