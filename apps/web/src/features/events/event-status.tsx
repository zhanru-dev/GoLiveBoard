import type { EventStatus } from "@goliveboard/contracts";

import { cn } from "cn";

import { Badge } from "@/components/ui/badge";

export const STATUS_LABELS: Readonly<Record<EventStatus, string>> = {
  DRAFT: "Draft",
  CONFIGURING: "Configuring",
  READY: "Ready",
  LIVE: "Live",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
  CANCELLED: "Cancelled",
};

export const STATUSES = Object.keys(STATUS_LABELS) as EventStatus[];

/**
 * Status colours (docs/design/ui-rebuild: the status pill): amber while
 * being prepared, green when ready or done, red while live or cancelled,
 * neutral otherwise. The word is always there: colour is never the only
 * signal.
 */
export const STATUS_STYLES: Readonly<Record<EventStatus, string>> = {
  DRAFT: "border-border bg-canvas text-foreground",
  CONFIGURING: "border-transparent bg-warning-soft text-warning",
  READY: "border-transparent bg-success-soft text-success",
  LIVE: "border-transparent bg-danger-soft text-danger",
  COMPLETED: "border-transparent bg-success-soft text-success",
  ARCHIVED: "border-border bg-canvas text-muted-foreground",
  CANCELLED: "border-transparent bg-danger-soft text-danger",
};

/** The status as text in a badge: colour is never the only signal. */
export function EventStatusBadge({
  status,
}: Readonly<{ status: EventStatus }>) {
  return (
    <Badge variant="outline" className={STATUS_STYLES[status]}>
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full bg-current",
          status === "LIVE" && "motion-safe:animate-pulse",
        )}
      />
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** The label of the button that moves an event from `from` to `to`. */
export function transitionLabel(from: EventStatus, to: EventStatus): string {
  switch (to) {
    case "CONFIGURING":
      return from === "DRAFT" ? "Start configuring" : "Back to configuring";
    case "READY":
      return "Mark ready";
    case "LIVE":
      return "Go live";
    case "COMPLETED":
      return "Complete event";
    case "ARCHIVED":
      return "Archive";
    case "CANCELLED":
      return "Cancel event";
    case "DRAFT":
      return "Back to draft";
    default:
      return to satisfies never;
  }
}
