"use client";

import type { EventDetail, Readiness } from "@goliveboard/contracts";
import { cn } from "cn";
import { type ReactNode, useCallback, useEffect, useState } from "react";

import { ApiError } from "@/lib/api";

import { remember } from "../onboarding/visits";

import { AccessPolicySection } from "./access-policy-section";
import { AllSettings, useAllSettings } from "./all-settings";
import { AudienceSection } from "./audience-section";
import { DetailsSection } from "./details-section";
import { EventHeader } from "./event-header";
import { HoldingSlateSection } from "./holding-slate-section";
import { LiveSection } from "./live-section";
import { ReadinessPanel, useReadiness } from "./readiness-panel";
import { RunbookSection } from "./runbook-section";
import { StreamSection } from "./stream-section";
import { TaskAction } from "./task-actions";
import { TaskCard } from "./task-card";
import { type LaunchControl, useLaunchControl } from "./use-launch-control";
import { useMove } from "./use-move";
import { ErrorBoundary } from "@/components/error-boundary";

/**
 * Launch Control (FR-LC-1 to FR-LC-4): what to do now, with only what that
 * needs; the score and its evidence; and every setting, one click away.
 */
export function LaunchControlPage({
  eventId,
  demoStreamUrl,
}: Readonly<{
  eventId: string;
  /** The one stream the demo workspace may use (DEMO_STREAM_URL). */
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
    <Loaded
      control={control}
      event={event.data}
      demoStreamUrl={demoStreamUrl}
    />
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
  const draft = event.status === "DRAFT";
  const assessment = (
    <ErrorBoundary what="the readiness panel">
      <ReadinessPanel control={control} eventId={event.id} overview={draft} />
    </ErrorBoundary>
  );
  const live = event.status === "LIVE";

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
        <ErrorBoundary what="the runbook">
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
      <div
        className={
          draft
            ? "grid min-w-0 items-start gap-2 sm:gap-4 lg:grid-cols-2"
            : "contents"
        }
      >
        {draft && !readiness.isError ? assessment : null}
        {shown === undefined || (readiness.isError && !dirty) ? null : (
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
                task={shown.task}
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
      <div className="grid gap-5">
        <div className="grid gap-8">
          {live ? (
            <details
              id="live-tools"
              open={settings.target === "live-interaction" || undefined}
            >
              <summary className="w-fit cursor-pointer py-3 font-medium">
                Chat and Q&A
              </summary>
              {liveControls}
            </details>
          ) : null}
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
                  ["runbook", "Runbook"],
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
                  href={`#${id}`}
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
