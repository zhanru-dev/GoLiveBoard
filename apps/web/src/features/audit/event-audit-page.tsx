"use client";

import { EventDetail } from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { api } from "@/lib/api";

import { eventKeys } from "../events/event-keys";
import { EventTabs } from "../events/event-tabs";
import { useMe } from "../shell/me-context";
import { AuditTrail } from "./audit-page";

/**
 * One event's audit trail, as a page of the event: its tabs and its title
 * stay (the owner's newcomer test, 8 December 2026: the tab led to the
 * workspace's trail, with neither, and the way back had to be found).
 */
export function EventAuditPage({ eventId }: Readonly<{ eventId: string }>) {
  const { workspaceId } = useMe().activeWorkspace;
  const event = useQuery({
    queryKey: eventKeys.detail(workspaceId, eventId),
    queryFn: ({ signal }) =>
      api(`/events/${eventId}`, { schema: EventDetail, workspaceId, signal }),
  });
  return (
    <div className="grid gap-6">
      {event.data === undefined ? (
        <Link
          href={`/events/${eventId}`}
          className="text-sm text-muted-foreground hover:underline"
        >
          ← Launch Control
        </Link>
      ) : (
        <EventTabs event={event.data} current="audit" />
      )}
      <h1 className="text-2xl font-semibold tracking-tight">
        {event.data === undefined
          ? "Audit trail"
          : `Audit trail: ${event.data.title}`}
      </h1>
      <AuditTrail eventId={eventId} />
    </div>
  );
}
