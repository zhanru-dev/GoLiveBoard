"use client";

import type { EventDetail, Readiness } from "@goliveboard/contracts";
import { cn } from "cn";
import { type ReactNode, type RefObject, useId, useState } from "react";

import { Term } from "@/components/term";

import { EventStatusBadge } from "../events/event-status";
import { CRITERION_LABELS, STATUS_STYLES, statusOf } from "./readiness-panel";

/** The id of the card's heading, which links to the score focus. */
export const READINESS_HEADING_ID = "readiness-heading";

const ENDED = new Set(["COMPLETED", "CANCELLED", "ARCHIVED"]);

/**
 * Where the event stands, above the work (the design package's readiness
 * card): the score with its evidence a click away (FR-LC-2, FR-LC-3),
 * whether anything blocks it, and the move that takes it on. What to do
 * is the task card's (task-card.tsx); this only says where things are.
 */
export function ReadinessCard({
  readiness,
  event,
  action,
  cardRef,
}: Readonly<{
  readiness: Readiness;
  event: EventDetail;
  /** The current task's move, if there is one (TaskMove). */
  action: ReactNode;
  cardRef?: RefObject<HTMLElement | null>;
}>) {
  const [expanded, setExpanded] = useState(false);
  const criteriaId = useId();
  const blockers = readiness.blockers.length;
  const ended = ENDED.has(event.status);
  return (
    <aside
      ref={cardRef}
      aria-labelledby={READINESS_HEADING_ID}
      // Score and standing side by side at every size, the move under them
      // on a phone (the design package's 320 px card): with the title, it
      // keeps the move in the first view at 320 x 640.
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-x-4 gap-y-3 rounded-lg border border-t-[3px] border-t-primary bg-card px-6 py-5 max-[560px]:px-4 max-[560px]:py-4 lg:grid-cols-[15rem_minmax(0,1fr)_auto] lg:items-center lg:gap-x-8 lg:gap-y-4"
    >
      <div className="grid min-w-0 content-start gap-1.5">
        <div className="flex items-center">
          <h2
            id={READINESS_HEADING_ID}
            tabIndex={-1}
            className="eyebrow rounded-sm text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Readiness score
          </h2>
          <Term term="readiness" label="Readiness" />
        </div>
        <p className="flex items-baseline gap-1">
          <span className="figures text-[2.75rem] leading-none font-[750] tracking-tight max-[560px]:text-[2.25rem]">
            {readiness.score}
          </span>
          <span className="text-base text-muted-foreground">/ 100</span>
        </p>
        <div
          aria-hidden="true"
          className="mt-1 h-2 overflow-hidden rounded-full bg-secondary"
        >
          <div
            className={cn(
              "h-2 rounded-full",
              blockers > 0 ? "bg-primary" : "bg-success",
            )}
            style={{ width: `${String(readiness.score)}%` }}
          />
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={criteriaId}
          className="min-h-11 w-fit rounded-sm text-[13px] font-[650] text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          <span className="sr-only">{expanded ? "Hide " : "Show "}</span>
          Scoring details
        </button>
      </div>
      <div className="grid min-w-0 content-start gap-2">
        <p className="flex flex-wrap items-center gap-2">
          {ended ? (
            <EventStatusBadge status={event.status} />
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[5px] px-2 py-[3px] text-[11px] font-bold",
                blockers > 0
                  ? "bg-warning-soft text-warning"
                  : "bg-success-soft text-success",
              )}
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-current"
              />
              {blockers > 0
                ? `${String(blockers)} blocking ${blockers === 1 ? "check" : "checks"}`
                : "No blocking checks"}
            </span>
          )}
        </p>
        <h3 className="type-h2 break-words max-lg:text-[1.0625rem] max-lg:leading-snug">
          {standing(event, blockers)}
        </h3>
        {ended ? null : (
          <p className="text-xs text-muted-foreground">
            {blockers > 0
              ? "The score is advisory: the event can be marked ready once nothing blocks it."
              : "The score is advisory, and separate from permission to go live."}
          </p>
        )}
      </div>
      {action === null ? null : (
        <div className="col-span-full min-w-0 lg:col-span-1 lg:justify-self-end">
          {action}
        </div>
      )}
      {expanded ? (
        <div id={criteriaId} className="grid gap-2 lg:col-span-full">
          <ul aria-label="Criteria" className="grid divide-y border-t">
            {readiness.criteria.map((criterion) => {
              const status = statusOf(criterion);
              return (
                <li
                  key={criterion.criterion}
                  className="grid gap-1 py-2.5 text-[13px]"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "rounded-[5px] px-1.5 py-0.5 text-[11px] font-bold",
                        STATUS_STYLES[status.tone],
                      )}
                    >
                      {status.label}
                    </span>
                    <span className="flex-1 font-[650]">
                      {CRITERION_LABELS[criterion.criterion]}
                    </span>
                    <span className="figures text-muted-foreground">
                      {criterion.score}/{criterion.maxScore}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{criterion.evidence}</p>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-subtle-foreground">
            Rule version {readiness.ruleVersion}
          </p>
        </div>
      ) : (
        <div id={criteriaId} hidden />
      )}
    </aside>
  );
}

/** Where the event stands, from its status and its blocking checks. */
function standing(event: EventDetail, blockers: number): string {
  switch (event.status) {
    case "DRAFT":
      return "Start preparing the event";
    case "CONFIGURING":
      return blockers > 0
        ? "Resolve the blockers to mark it ready"
        : "Nothing blocks marking it ready";
    case "READY":
      return "Ready for a go-live decision";
    case "LIVE":
      return "The event is live";
    case "COMPLETED":
      return "The event has ended";
    case "CANCELLED":
      return "The event was cancelled";
    case "ARCHIVED":
      return "The event is archived";
    default:
      return event.status satisfies never;
  }
}
