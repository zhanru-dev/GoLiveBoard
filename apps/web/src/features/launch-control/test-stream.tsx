"use client";

import type { EventDetail } from "@goliveboard/contracts";
import { createContext, type ReactNode, useContext } from "react";

import { useMe } from "../shell/me-context";

/**
 * The deployment's test stream (DEMO_STREAM_URL): a public sample video.
 * The demo workspace may use no other stream; every other workspace may
 * try GoLiveBoard with it before it has a stream of its own (decision D,
 * December 2026). Read by the page at request time.
 */
const TestStream = createContext<string | undefined>(undefined);

export function TestStreamProvider({
  url,
  children,
}: Readonly<{ url: string | undefined; children: ReactNode }>) {
  return <TestStream value={url}>{children}</TestStream>;
}

/** The deployment's test stream, if it has one. */
export function useTestStream(): string | undefined {
  return useContext(TestStream);
}

/**
 * Whether attendees would see the test stream instead of the event: its
 * stream is the test stream, outside the demo (where nothing else is
 * possible, so there is nothing to remind anyone of).
 */
export function useShowsTestStream(
  event: Pick<EventDetail, "streamUrl">,
): boolean {
  const url = useTestStream();
  const { isDemo } = useMe().activeWorkspace;
  return !isDemo && url !== undefined && event.streamUrl === url;
}

/** Said wherever the test stream is in use, and before going live with it. */
export const TEST_STREAM_IN_USE =
  "Attendees will see the test stream, a sample video, not your event.";
