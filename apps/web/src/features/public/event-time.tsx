"use client";

import { useSyncExternalStore } from "react";

import { formatInZone } from "@/lib/time";

const noSubscription = () => () => undefined;

/**
 * The event's start and end in the visitor's own time zone (FR-AD-1). The
 * server does not know that zone, so it renders the event's; the browser
 * then shows its own.
 */
export function EventTime({
  startsAt,
  endsAt,
  eventTimeZone,
}: Readonly<{ startsAt: string; endsAt: string; eventTimeZone: string }>) {
  const zone = useSyncExternalStore(
    noSubscription,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => eventTimeZone,
  );
  // The server and the browser format with their own locale data, which
  // differs between versions: Chromium 159 names London's winter time
  // "GMT+0" where Node 26 says "GMT". So the text may differ while hydrating;
  // the browser shows the visitor's zone straight afterwards anyway.
  return (
    <p className="text-muted-foreground">
      <time dateTime={startsAt} suppressHydrationWarning>
        {formatInZone(startsAt, zone)}
      </time>
      {" – "}
      <time dateTime={endsAt} suppressHydrationWarning>
        {formatInZone(endsAt, zone)}
      </time>
    </p>
  );
}
