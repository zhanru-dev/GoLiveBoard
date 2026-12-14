"use client";

import { EventPage, type EventStatus } from "@goliveboard/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { PageLink } from "@/components/page-link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatInZone } from "@/lib/time";

import { useMe } from "../shell/me-context";
import { eventKeys } from "./event-keys";
import { EventStatusBadge } from "./event-status";
import type { EventListFilters } from "./event-list-filters";

function listPath(filters: EventListFilters, cursor: string | undefined) {
  const params = new URLSearchParams();
  if (filters.q !== undefined) params.set("q", filters.q);
  if (filters.status !== undefined) params.set("status", filters.status);
  if (filters.from !== undefined) params.set("from", filters.from);
  if (filters.to !== undefined) params.set("to", filters.to);
  if (cursor !== undefined) params.set("cursor", cursor);
  const query = params.toString();
  return query === "" ? "/events" : `/events?${query}`;
}

/**
 * The "All events" panel: its heading, then `children` (the filters), then
 * the list. The heading says how many are loaded, never a total the API has
 * not given (the design's v1.1 correction).
 */
export function EventsTable({
  filters,
  onClearFilters,
  children,
}: Readonly<{
  filters: EventListFilters;
  onClearFilters: () => void;
  children: ReactNode;
}>) {
  const { workspaceId } = useMe().activeWorkspace;
  const events = useInfiniteQuery({
    queryKey: eventKeys.list(workspaceId, filters),
    queryFn: ({ pageParam, signal }) =>
      api(listPath(filters, pageParam), {
        schema: EventPage,
        workspaceId,
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

  const items = events.data?.pages.flatMap((page) => page.items) ?? [];
  const list = (): ReactNode => {
    if (events.isPending) {
      return (
        <p role="status" className="px-5 py-8 text-muted-foreground">
          Loading events…
        </p>
      );
    }
    if (events.isError) {
      return (
        <p role="alert" className="px-5 py-8 text-destructive">
          Could not load the events.
        </p>
      );
    }
    if (items.length === 0) {
      const filtered = Object.keys(filters).length > 0;
      return filtered ? (
        <div className="grid justify-items-start gap-3 px-5 py-8">
          <p className="text-muted-foreground">
            No events match these filters.
          </p>
          <Button variant="outline" size="sm" onClick={onClearFilters}>
            Clear filters
          </Button>
        </div>
      ) : (
        <p className="px-5 py-8 text-muted-foreground">
          No events yet. Create one to start preparing it.
        </p>
      );
    }
    return (
      <>
        <Table scrollLabel="All events" className="min-w-[640px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Event</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Starts (event time zone)</TableHead>
              <TableHead>Owner</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((event) => (
              // The whole row opens the event: its title's link covers it.
              <TableRow key={event.id} className="relative hover:bg-canvas">
                <TableCell className="py-[18px] whitespace-normal">
                  <PageLink
                    href={eventHref(event)}
                    className="font-[650] text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                  >
                    {event.title}
                  </PageLink>
                </TableCell>
                <TableCell>
                  <EventStatusBadge status={event.status} />
                </TableCell>
                <TableCell>
                  {formatInZone(event.startsAt, event.timeZone)}
                </TableCell>
                <TableCell className="pr-12">
                  {event.owner?.name ?? "—"}
                  <ChevronRight
                    aria-hidden="true"
                    className="absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {events.hasNextPage ? (
          <div className="border-t px-5 py-4">
            <Button
              variant="outline"
              size="sm"
              disabled={events.isFetchingNextPage}
              onClick={() => void events.fetchNextPage()}
            >
              {events.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        ) : null}
      </>
    );
  };

  return (
    <section
      aria-labelledby="all-events"
      className="mt-2 overflow-hidden rounded-lg border bg-card"
    >
      <div className="grid gap-1 border-b px-5 pt-5 pb-4">
        <h2 id="all-events" className="type-h2">
          All events
        </h2>
        {items.length === 0 ? null : (
          <p className="text-xs text-muted-foreground">
            {items.length} shown{events.hasNextPage ? ", more to load" : ""}
          </p>
        )}
      </div>
      {children}
      {list()}
    </section>
  );
}

/**
 * Where an event opens: where its work is now (the owner's walkthrough,
 * December 2026: a live event opened on Launch Control, one click from the
 * operations room). Its tabs lead everywhere else.
 */
export function eventHref(
  event: Readonly<{ id: string; status: EventStatus }>,
) {
  if (event.status === "LIVE") {
    return `/events/${event.id}/live`;
  }
  if (event.status === "COMPLETED") {
    return `/events/${event.id}/report`;
  }
  return `/events/${event.id}`;
}
