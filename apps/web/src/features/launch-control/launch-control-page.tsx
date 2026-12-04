"use client";

import type { EventDetail, ReadinessSection } from "@goliveboard/contracts";
import { type ReactNode, useEffect } from "react";

import { ApiError } from "@/lib/api";

import { remember } from "../onboarding/visits";

import { AccessPolicySection } from "./access-policy-section";
import { AudienceSection } from "./audience-section";
import { DetailsSection } from "./details-section";
import { EventHeader } from "./event-header";
import { HoldingSlateSection } from "./holding-slate-section";
import { LiveSection } from "./live-section";
import { ReadinessPanel, useReadiness } from "./readiness-panel";
import { RunbookSection } from "./runbook-section";
import { StreamSection } from "./stream-section";
import { TaskCard } from "./task-card";
import { type LaunchControl, useLaunchControl } from "./use-launch-control";
import { useMove } from "./use-move";
import { ErrorBoundary } from "@/components/error-boundary";

/**
 * Launch Control (FR-LC-1 to FR-LC-4): what to do now, then everything that
 * decides whether the event can go live, with the readiness score that sums
 * it up.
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
  /** Where readiness says this part's tasks are done, if it says so. */
  readonly section?: ReadinessSection;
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
  const task = readiness.data?.task;

  // Each part fails on its own: one that cannot render leaves the others
  // working (error-boundary.tsx).
  const parts: Part[] = [
    {
      key: "runbook",
      section: "RUNBOOK",
      node: (
        <ErrorBoundary what="the runbook">
          <RunbookSection control={control} event={event} />
        </ErrorBoundary>
      ),
    },
    {
      key: "access-policy",
      section: "ACCESS_POLICY",
      node: (
        <ErrorBoundary what="the access policy">
          <AccessPolicySection control={control} eventId={event.id} />
        </ErrorBoundary>
      ),
    },
    {
      key: "stream",
      section: "STREAM",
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
      section: "HOLDING_SLATE",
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
    {
      key: "live",
      node: (
        <ErrorBoundary what="the live controls">
          <LiveSection control={control} event={event} />
        </ErrorBoundary>
      ),
    },
    {
      key: "details",
      section: "DETAILS",
      node: (
        <ErrorBoundary what="the event's details">
          <DetailsSection control={control} event={event} />
        </ErrorBoundary>
      ),
    },
  ];
  // The section where the current task is done moves into its card. Until
  // readiness is known nothing is placed, so no section jumps (and loses
  // what was typed into it) when it arrives.
  if (readiness.isPending) {
    return (
      <div className="grid gap-8">
        <EventHeader control={control} event={event} move={move} />
        <p role="status">Loading what to do next…</p>
      </div>
    );
  }
  const inCard =
    task === undefined || task.section === null
      ? undefined
      : parts.find(({ section }) => section === task.section);
  const rest = parts.filter((part) => part !== inCard);

  return (
    <div className="grid gap-8">
      <EventHeader control={control} event={event} move={move} task={task} />
      {readiness.data === undefined ? null : (
        <ErrorBoundary what="the current task">
          <TaskCard
            task={readiness.data.task}
            steps={readiness.data.steps}
            score={readiness.data.score}
            improvements={readiness.data.nextActions}
            event={event}
            move={move}
            canEdit={control.canEdit}
          >
            {inCard?.node}
          </TaskCard>
        </ErrorBoundary>
      )}
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:items-start">
        <div className="grid gap-8">
          {rest.map(({ key, node }) => (
            <div key={key}>{node}</div>
          ))}
        </div>
        <ErrorBoundary what="the readiness panel">
          <ReadinessPanel control={control} eventId={event.id} />
        </ErrorBoundary>
      </div>
    </div>
  );
}
