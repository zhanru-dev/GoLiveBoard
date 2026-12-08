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
 * where to stop it; and, once it has stopped, that it has. The same for its
 * backup stream (FR-ST-5), whose encoder runs on its own. Followed while
 * either is checked after the end.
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
      const data = query.state.data;
      return [data?.state, data?.backup?.state].some(
        (state) => state === "CHECKING" || state === "STILL_LIVE",
      )
        ? AFTER_END_POLL_MS
        : false;
    },
  });
  const data = afterEnd.data;
  if (data === undefined) {
    return null;
  }
  return (
    <>
      <StreamState stream={data} zone={zone} />
      {data.backup === null ? null : (
        <StreamState stream={data.backup} zone={zone} backup />
      )}
    </>
  );
}

/** One stream after the end: still live, with where to stop it, or stopped. */
function StreamState({
  stream,
  zone,
  backup = false,
}: Readonly<{
  stream: Pick<StreamAfterEnd, "state" | "url" | "checkedAt">;
  zone: string;
  backup?: boolean;
}>) {
  const provider =
    streamProvider(stream.url)?.name ?? "your streaming provider";
  const at =
    stream.checkedAt === null
      ? ""
      : ` (checked at ${timeInZone(stream.checkedAt, zone)})`;
  switch (stream.state) {
    case "STILL_LIVE":
      return (
        <div
          role="status"
          className="grid gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          <p className="font-medium">
            Your {backup ? "backup stream" : "stream"} is still live at{" "}
            {provider}
            {at}.
          </p>
          <p>
            Attendees no longer see it, but {backup ? "its" : "your"} encoder is
            still sending it, and {provider} may still be billing for it.
          </p>
          <StopStreamLink streamUrl={stream.url} backup={backup} />
        </div>
      );
    case "STOPPED":
      return (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <CircleCheck aria-hidden="true" className="size-4 text-success" />
          The {backup ? "backup stream" : "stream"} has stopped at {provider}
          {at}.
        </p>
      );
    case "CHECKING":
    case "NONE":
      return null;
  }
}
