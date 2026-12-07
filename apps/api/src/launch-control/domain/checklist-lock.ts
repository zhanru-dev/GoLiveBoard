import type { EventStatus } from "@goliveboard/contracts";

/**
 * Whether the checklist is locked: once the event has gone live, it is the
 * record of what was confirmed before, and nothing in it changes (#7, the
 * owner's walkthrough, December 2026). An archived event is read-only
 * anyway (lockWritableEvent).
 */
export function isChecklistLocked(status: EventStatus): boolean {
  return status === "LIVE" || status === "COMPLETED";
}
