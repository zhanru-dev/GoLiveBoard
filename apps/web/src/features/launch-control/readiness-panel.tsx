"use client";

import {
  Readiness,
  type ReadinessCriterion,
  type ReadinessSection,
} from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { useId, useState } from "react";

import { Term } from "@/components/term";
import { api } from "@/lib/api";

import { eventKeys } from "../events/event-keys";
import { LIVE_REFRESH_MS, type LaunchControl } from "./use-launch-control";

const CRITERION_LABELS: Readonly<Record<ReadinessCriterion, string>> = {
  ACCESS_POLICY: "Access policy",
  STREAM_REACHABLE: "Stream reachable",
  CRITICAL_TASKS_DONE: "Critical checks done",
  HOLDING_SLATE: "Holding slate",
  ALL_TASKS_DONE: "All checks done",
  OWNER_AND_DESCRIPTION: "Owner and description",
};

/** The anchor of the section where a criterion is fixed. */
export const SECTION_IDS: Readonly<Record<ReadinessSection, string>> = {
  ACCESS_POLICY: "access-policy",
  STREAM: "stream",
  RUNBOOK: "checklist",
  HOLDING_SLATE: "holding-slate",
  DETAILS: "details",
};

/** The event's readiness, shared by the panel and the header (one request). */
export function useReadiness(control: LaunchControl, eventId: string) {
  return useQuery({
    // Opening a secondary editor must not restart a failed task lookup.
    retryOnMount: false,
    queryKey: eventKeys.readiness(control.workspaceId, eventId),
    queryFn: ({ signal }) =>
      api(`/events/${eventId}/readiness`, {
        schema: Readiness,
        workspaceId: control.workspaceId,
        signal,
      }),
    // While a requested check is under way, look often, so its result shows
    // within seconds (independent review: it took up to 15).
    refetchInterval: (query) => {
      const waiting = query.state.data?.task.waiting;
      return waiting === undefined || waiting === null || waiting.stuck
        ? LIVE_REFRESH_MS
        : WAITING_REFRESH_MS;
    },
  });
}

/** How often readiness is fetched while the system is working on the task. */
export const WAITING_REFRESH_MS = 2000;

/**
 * FR-LC-2 and FR-LC-3: the score and its evidence. What to do next is the
 * current task card's alone (task-card.tsx): the next actions here were
 * ordered by points, and contradicted it.
 */
export function ReadinessPanel({
  control,
  eventId,
  overview = false,
}: Readonly<{ control: LaunchControl; eventId: string; overview?: boolean }>) {
  const readiness = useReadiness(control, eventId);

  return (
    <aside
      aria-labelledby="readiness-heading"
      className={cn(
        "grid min-w-0 rounded-xl border bg-card",
        overview ? "gap-1 px-4 py-3 sm:p-5" : "gap-4 p-5 sm:p-6",
      )}
    >
      <div className="flex flex-wrap items-center">
        <h2
          id="readiness-heading"
          tabIndex={-1}
          className="text-lg font-semibold"
        >
          Readiness
        </h2>
        <Term term="readiness" label="Readiness" />
        {overview && readiness.isSuccess ? (
          <p className="figures ml-auto text-xl font-semibold">
            {readiness.data.score}
            <span className="text-sm text-muted-foreground">/100</span>
          </p>
        ) : null}
      </div>
      {readiness.isPending ? <p role="status">Assessing readiness…</p> : null}
      {readiness.isError ? (
        <p role="alert">Could not assess readiness.</p>
      ) : null}
      {readiness.isSuccess ? (
        <Assessment readiness={readiness.data} overview={overview} />
      ) : null}
    </aside>
  );
}

function Assessment({
  readiness,
  overview,
}: Readonly<{ readiness: Readiness; overview: boolean }>) {
  const [expanded, setExpanded] = useState(false);
  const criteriaId = useId();
  // Wide, tall screens can show all six explanations alongside the first task.
  // On smaller screens the scores stay visible and the notes open in place;
  // on a phone the scores open with them.
  const evidenceClass =
    overview && !expanded
      ? "hidden lg:[@media(min-height:46rem)]:block"
      : undefined;
  const blocked = readiness.blockers.length > 0;
  let assessmentText = blocked
    ? `${String(readiness.blockers.length)} hard ${readiness.blockers.length === 1 ? "blocker" : "blockers"} must be resolved before the event can be marked ready or go live.`
    : "No hard blockers: the event can be marked ready.";
  if (overview) {
    assessmentText = blocked
      ? `${String(readiness.blockers.length)} blocking ${readiness.blockers.length === 1 ? "check" : "checks"}`
      : "No blocking checks";
  }
  return (
    <>
      {!overview && (
        <p className="flex items-baseline gap-1">
          <span className="figures text-5xl font-semibold tracking-tight">
            {readiness.score}
          </span>
          <span className="figures text-lg text-subtle-foreground">/100</span>
        </p>
      )}
      <div
        aria-hidden="true"
        className="h-2 overflow-hidden rounded-full bg-secondary"
      >
        <div
          className={cn(
            "h-2 rounded-full",
            blocked ? "bg-primary" : "bg-success",
          )}
          style={{ width: `${String(readiness.score)}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-2">
        <p
          className={cn(
            "text-sm",
            blocked ? "font-medium text-danger" : "text-success",
          )}
        >
          {assessmentText}
        </p>
        {overview && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={criteriaId}
            className="ml-auto min-h-11 w-fit text-sm font-medium text-primary underline underline-offset-4 lg:[@media(min-height:46rem)]:hidden"
            onClick={() => {
              setExpanded(!expanded);
            }}
          >
            <span className="sr-only">{expanded ? "Hide " : "Show "}</span>
            Scoring details
          </button>
        )}
      </div>
      {/* A draft's score on a phone is its summary until asked for more,
          so the summary and Start configuring share the first view at 320
          x 640, whatever the title (the first-use recheck, December 2026). */}
      <ul
        id={criteriaId}
        className={cn(
          "grid divide-y",
          overview && !expanded && "max-sm:hidden",
        )}
        aria-label="Criteria"
      >
        {readiness.criteria.map((criterion) => {
          const status = statusOf(criterion);
          return (
            <li
              key={criterion.criterion}
              className={cn(
                "grid gap-1 text-sm",
                overview ? "py-0.5 sm:py-1" : "py-3 first:pt-0",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-xs font-semibold",
                    STATUS_STYLES[status.tone],
                  )}
                >
                  {status.label}
                </span>
                <span className="flex-1 font-medium">
                  {CRITERION_LABELS[criterion.criterion]}
                </span>
                <span className="figures text-muted-foreground">
                  {criterion.score}/{criterion.maxScore}
                </span>
              </div>
              <p className={cn("text-muted-foreground", evidenceClass)}>
                {criterion.evidence}
              </p>
            </li>
          );
        })}
      </ul>
      <p className={cn("text-xs text-subtle-foreground", evidenceClass)}>
        Rule version {readiness.ruleVersion}
      </p>
    </>
  );
}

type Tone = "blocking" | "passed" | "partial";

const STATUS_STYLES: Readonly<Record<Tone, string>> = {
  blocking: "bg-danger-soft text-danger",
  passed: "bg-success-soft text-success",
  partial: "bg-warning-soft text-warning",
};

/** A criterion at a glance: a blocker, full marks, or something short of them. */
export function statusOf(criterion: {
  blocking: boolean;
  score: number;
  maxScore: number;
}): { tone: Tone; label: string } {
  if (criterion.blocking) {
    return { tone: "blocking", label: "Blocker" };
  }
  return criterion.score === criterion.maxScore
    ? { tone: "passed", label: "Passed" }
    : { tone: "partial", label: "Partial" };
}
