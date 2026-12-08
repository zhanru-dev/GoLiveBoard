"use client";

import type {
  CurrentTaskKind,
  EventDetail,
  PreparationStep,
  Readiness,
} from "@goliveboard/contracts";
import { cn } from "cn";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { ApiError } from "@/lib/api";
import { goTo } from "@/lib/navigation";

import { remember } from "../onboarding/visits";

import { AccessPolicySection } from "./access-policy-section";
import { AllSettings, useAllSettings } from "./all-settings";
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
import { ReadinessPanel, useReadiness } from "./readiness-panel";
import { RunbookSection } from "./runbook-section";
import { ShareWithAttendees } from "./share-with-attendees";
import { StepList, StepView, stepTitleId } from "./step-list";
import { StreamSection } from "./stream-section";
import { TaskAction } from "./task-actions";
import { CURRENT_TASK_TITLE_ID, TaskCard } from "./task-card";
import { type LaunchControl, useLaunchControl } from "./use-launch-control";
import { useMove } from "./use-move";
import { ErrorBoundary } from "@/components/error-boundary";

/**
 * Launch Control (FR-LC-1 to FR-LC-4): what to do now, with only what that
 * needs, and every step beside it; the score and its evidence; and every
 * setting, one click away.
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

interface Part {
  readonly key: string;
  readonly node: ReactNode;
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
  const move = useMove(control, event.id);
  const [dirty, setDirty] = useState(false);
  const { shown, held, showLatest } = useHeldTask(readiness.data, dirty);
  const settings = useAllSettings();
  const steps = readiness.isError ? [] : (shown?.steps ?? []);
  const step = useOpenStep(steps, shown?.task.kind);
  const draft = event.status === "DRAFT";
  const assessment = (
    <ErrorBoundary what="the readiness panel">
      <ReadinessPanel control={control} eventId={event.id} overview={draft} />
    </ErrorBoundary>
  );
  const live = event.status === "LIVE";
  useLiveInteractionInOpsRoom(event);

  // Each part fails on its own: one that cannot render leaves the others
  // working (error-boundary.tsx).
  const liveControls = (
    <ErrorBoundary what="the live controls">
      <LiveSection control={control} event={event} />
    </ErrorBoundary>
  );
  const parts: Part[] = [
    {
      key: "runbook",
      node: (
        <ErrorBoundary what="the checklist">
          <RunbookSection control={control} event={event} />
        </ErrorBoundary>
      ),
    },
    {
      key: "access-policy",
      node: (
        <ErrorBoundary what="the access policy">
          <AccessPolicySection control={control} eventId={event.id} />
        </ErrorBoundary>
      ),
    },
    {
      key: "stream",
      node: (
        <ErrorBoundary what="the stream">
          <StreamSection
            control={control}
            event={event}
            demoStreamUrl={demoStreamUrl}
          />
        </ErrorBoundary>
      ),
    },
    {
      key: "holding-slate",
      node: (
        <ErrorBoundary what="the holding slate">
          <HoldingSlateSection control={control} eventId={event.id} />
        </ErrorBoundary>
      ),
    },
    {
      key: "audience",
      node: (
        <ErrorBoundary what="the audience">
          <AudienceSection control={control} event={event} />
        </ErrorBoundary>
      ),
    },
    // While live, chat and Q&A are part of the work, not a setting.
    ...(live ? [] : [{ key: "live", node: liveControls }]),
    {
      key: "details",
      node: (
        <ErrorBoundary what="the event's details">
          <DetailsSection control={control} event={event} />
        </ErrorBoundary>
      ),
    },
  ];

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
    <div
      className={cn(
        "mx-auto grid w-full max-w-4xl gap-5",
        draft && "max-sm:gap-2",
      )}
    >
      <EventHeader
        control={control}
        event={event}
        move={move}
        task={readiness.isError ? undefined : shown?.task}
        onChangeTime={
          control.canEdit && timeChangeable(event.status)
            ? () => {
                settings.show(EVENT_TIMES_ID);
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
      {event.status === "READY" || event.status === "LIVE" ? (
        <ShareWithAttendees
          control={control}
          event={event}
          onShowAudience={() => {
            settings.show("audience");
          }}
        />
      ) : null}
      {shown === undefined ? null : (
        <Work
          draft={draft}
          assessment={readiness.isError ? null : assessment}
          steps={
            steps.length === 0 ? null : (
              <ErrorBoundary what="the steps">
                <StepList
                  steps={steps}
                  task={shown.task}
                  viewing={step.viewing}
                  onOpen={step.open}
                />
              </ErrorBoundary>
            )
          }
        >
          <div hidden={step.viewing !== undefined} className="min-w-0">
            {readiness.isError && !dirty ? null : (
              <ErrorBoundary what="the current task">
                <TaskCard
                  task={shown.task}
                  steps={shown.steps}
                  score={shown.score}
                  improvements={shown.nextActions}
                  event={event}
                  move={move}
                  canEdit={control.canEdit && !readiness.isError}
                  unavailable={readiness.isError}
                  held={held}
                  onShowLatest={showLatest}
                  onShowSetting={settings.show}
                >
                  <TaskAction
                    kind={shown.task.kind}
                    control={control}
                    event={event}
                    demoStreamUrl={demoStreamUrl}
                    onDirtyChange={setDirty}
                    onShowSetting={settings.show}
                  />
                </TaskCard>
              </ErrorBoundary>
            )}
          </div>
          {step.kept.map((kind) => {
            const index = steps.findIndex((each) => each.kind === kind);
            const kept = steps[index];
            return kept === undefined ? null : (
              <ErrorBoundary key={kind} what="the step">
                <StepView
                  step={kept}
                  number={index + 1}
                  total={steps.length}
                  task={shown.task}
                  control={control}
                  event={event}
                  demoStreamUrl={demoStreamUrl}
                  hidden={kind !== step.viewing}
                  onBack={() => {
                    step.open(undefined);
                  }}
                  onShowSetting={settings.show}
                />
              </ErrorBoundary>
            );
          })}
        </Work>
      )}
      <div className="grid gap-5">
        <div className="grid gap-8">
          {/* While live, chat and Q&A are in the operations room. */}
          <AllSettings
            open={settings.open}
            onOpenChange={settings.setOpen}
            target={settings.target}
          >
            <nav
              aria-label="Settings sections"
              className="flex flex-wrap gap-x-4 text-sm font-medium text-primary"
            >
              {(
                [
                  ["readiness-heading", "Readiness"],
                  ["runbook", "Checklist"],
                  ["access-policy", "Registration"],
                  ["stream", "Video"],
                  ["holding-slate", "Waiting image"],
                  ["audience", "Audience"],
                  ["live-interaction", "Interaction"],
                  ["details", "Event details"],
                ] as const
              ).map(([id, label]) => (
                <a
                  key={id}
                  className="py-3 underline-offset-4 hover:underline"
                  href={
                    // While live, chat and Q&A are in the operations room.
                    live && id === "live-interaction"
                      ? `/events/${event.id}/live`
                      : `#${id}`
                  }
                >
                  {label}
                </a>
              ))}
            </nav>
            {draft ? null : assessment}
            {parts.map(({ key, node }) => (
              <div key={key}>{node}</div>
            ))}
          </AllSettings>
        </div>
      </div>
    </div>
  );
}

/**
 * Where the work sits: while the event is being prepared, the steps beside
 * the editor (below it in a draft, after the score, so that on a phone
 * Start configuring stays in the first view). The editor keeps its place in
 * the tree when a draft starts being prepared, so the card is not mounted
 * again and can move focus to the first task.
 */
function Work({
  draft,
  assessment,
  steps,
  children,
}: Readonly<{
  draft: boolean;
  assessment: ReactNode;
  steps: ReactNode;
  children: ReactNode;
}>) {
  let layout = "gap-3 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-5";
  if (draft) {
    layout = "gap-2 sm:gap-4 lg:grid-cols-2";
  } else if (steps === null) {
    layout = "gap-4";
  }
  return (
    <div className={cn("grid min-w-0 items-start", layout)}>
      {draft ? assessment : null}
      {draft ? null : steps}
      <div className="grid min-w-0 gap-4">{children}</div>
      {draft && steps !== null ? (
        <div className="min-w-0 lg:col-start-2">{steps}</div>
      ) : null}
    </div>
  );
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
