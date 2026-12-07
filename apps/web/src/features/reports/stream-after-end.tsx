"use client";

import { StreamAfterEnd } from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";

import { api } from "@/lib/api";
import { timeInZone } from "@/lib/time";

import { StopStreamLink } from "../launch-control/stop-stream";
import { streamProvider } from "../live/stream-provider";

/** As often as the stream is checked. */
export const AFTER_END_POLL_MS = 30_000;

/**
 * #11 (the owner's walkthrough, December 2026): after the event, whether
 * the stream still runs at the provider, which may still be billing, with
 * where to stop it; and, once it has stopped, that it has. Followed while
 * the stream is checked after the end.
 */
export function StreamAfterEndNotice({
  eventId,
  workspaceId,
  zone,
}: Readonly<{ eventId: string; workspaceId: string; zone: string }>) {
  const afterEnd = useQuery({
    queryKey: ["stream-after-end", workspaceId, eventId],
    queryFn: ({ signal }) =>
      api(`/events/${eventId}/stream/after-end`, {
        schema: StreamAfterEnd,
        workspaceId,
        signal,
      }),
    refetchInterval: (query) => {
      const state = query.state.data?.state;
      return state === "CHECKING" || state === "STILL_LIVE"
        ? AFTER_END_POLL_MS
        : false;
    },
  });
  const data = afterEnd.data;
  if (data === undefined) {
    return null;
  }
  const provider = streamProvider(data.url)?.name ?? "your streaming provider";
  const at =
    data.checkedAt === null
      ? ""
      : ` (checked at ${timeInZone(data.checkedAt, zone)})`;
  switch (data.state) {
    case "STILL_LIVE":
      return (
        <div
          role="status"
          className="grid gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          <p className="font-medium">
            Your stream is still live at {provider}
            {at}.
          </p>
          <p>
            Attendees no longer see it, but your encoder is still sending it,
            and {provider} may still be billing for it.
          </p>
          <StopStreamLink streamUrl={data.url} />
        </div>
      );
    case "STOPPED":
      return (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <CircleCheck aria-hidden="true" className="size-4 text-success" />
          The stream has stopped at {provider}
          {at}.
        </p>
      );
    case "CHECKING":
    case "NONE":
      return null;
  }
}
