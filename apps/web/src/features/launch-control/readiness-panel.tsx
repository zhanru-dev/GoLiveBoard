"use client";

import {
  Readiness,
  type ReadinessCriterion,
  type ReadinessSection,
} from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

import { eventKeys } from "../events/event-keys";
import { LIVE_REFRESH_MS, type LaunchControl } from "./use-launch-control";

export const CRITERION_LABELS: Readonly<Record<ReadinessCriterion, string>> = {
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

/** The event's readiness, shared by the card and the page (one request). */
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

type Tone = "blocking" | "passed" | "partial";

export const STATUS_STYLES: Readonly<Record<Tone, string>> = {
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
