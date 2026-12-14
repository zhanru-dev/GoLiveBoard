"use client";

import { EventPage } from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import { PageLink } from "@/components/page-link";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatInZone } from "@/lib/time";

import { useMe } from "../shell/me-context";
import { eventKeys } from "./event-keys";
import { EventStatusBadge } from "./event-status";
import { eventHref } from "./events-table";

/**
 * The design's priority row, from records the API returns: the events that
 * are live now, whatever the list below is filtered to. No row when none
 * is, or when they cannot be loaded (the list says that).
 */
export function LiveNow() {
  const { workspaceId } = useMe().activeWorkspace;
  const live = useQuery({
    queryKey: [...eventKeys.all(workspaceId), "live-now"],
    queryFn: ({ signal }) =>
      api("/events?status=LIVE&limit=5", {
        schema: EventPage,
        workspaceId,
        signal,
      }),
  });
  const items = (live.data?.items ?? []).filter(
    (event) => event.status === "LIVE",
  );
  const [event] = items;
  if (event === undefined) {
    return null;
  }
  const others = items.length - 1;
  const more = (live.data?.nextCursor ?? null) !== null;
  const owner = event.owner?.name;
  return (
    <section
      aria-labelledby="live-now"
      className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-t-[3px] border-t-primary bg-card px-6 py-5"
    >
      <div className="grid min-w-0 gap-1.5">
        <p id="live-now" className="eyebrow text-primary">
          Live now
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="type-h2 break-words">{event.title}</h2>
          <EventStatusBadge status={event.status} />
        </div>
        <p className="text-xs text-muted-foreground">
          {formatInZone(event.startsAt, event.timeZone)}
          {owner === undefined ? "" : ` · ${owner}`}
        </p>
        {others > 0 || more ? (
          <p className="text-xs text-muted-foreground">
            {more
              ? "More events are live."
              : `${String(others)} more ${others === 1 ? "event is" : "events are"} live.`}
          </p>
        ) : null}
      </div>
      <Button asChild className="max-[850px]:w-full">
        <PageLink href={eventHref(event)}>
          Open operations room
          <ArrowRight aria-hidden="true" />
        </PageLink>
      </Button>
    </section>
  );
}
