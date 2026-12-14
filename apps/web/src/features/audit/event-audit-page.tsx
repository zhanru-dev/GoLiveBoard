"use client";

import { EventDetail } from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { api } from "@/lib/api";

import { eventKeys } from "../events/event-keys";
import { EventPageHeader } from "../events/event-page-header";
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
        <>
          <Link
            href={`/events/${eventId}`}
            className="text-sm text-muted-foreground hover:underline"
          >
            ← Launch Control
          </Link>
          <h1 className="type-h1">Audit trail</h1>
        </>
      ) : (
        <EventPageHeader
          event={event.data}
          current="audit"
          label={`Audit trail: ${event.data.title}`}
          subtitle="Every change to this event: who made it, and when."
        />
      )}
      <AuditTrail eventId={eventId} />
    </div>
  );
}
