import type { EventStatus } from "@goliveboard/contracts";

/**
 * Whether attendees see the holding slate instead of the stream (FR-RN-9):
 * only while the event is live. A hold left up when the event ends means
 * nothing; the end clears it anyway.
 */
export function isOnHold(event: {
  readonly status: EventStatus;
  readonly onHoldSince: Date | null;
}): boolean {
  return event.status === "LIVE" && event.onHoldSince !== null;
}
