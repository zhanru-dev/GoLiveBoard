import type { EventStatus } from "@goliveboard/contracts";
import Link from "next/link";
import type { ReactNode } from "react";

import { EventStatusBadge } from "./event-status";
import { type EventPage, EventTabs } from "./event-tabs";

/**
 * The head of an event's report and audit trail, as on Launch Control: the
 * way back to all events, the event's title (named for the page, so the
 * page's heading says where one is), its status and the page's actions,
 * then the event's pages.
 */
export function EventPageHeader({
  event,
  current,
  label,
  subtitle,
  actions,
}: Readonly<{
  event: { id: string; slug: string; status: EventStatus; title: string };
  current: EventPage;
  /** The heading's name: "Report: Launch". */
  label: string;
  subtitle: ReactNode;
  actions?: ReactNode;
}>) {
  return (
    <header className="grid gap-2">
      <Link
        href="/events"
        className="inline-flex min-h-8 w-fit items-center text-xs text-primary underline-offset-4 hover:underline max-[850px]:min-h-11"
      >
        <span aria-hidden="true">←&nbsp;</span>All events
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="grid min-w-0 gap-1.5">
          <h1 aria-label={label} className="type-h1 break-words">
            {event.title}
          </h1>
          <p className="text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge status={event.status} />
          {actions}
        </div>
      </div>
      <div className="mt-2">
        <EventTabs event={event} current={current} />
      </div>
    </header>
  );
}
