import type { EventStatus } from "@goliveboard/contracts";

/** The stages an event moves through, in order (docs/03, section 2). */
export const STAGES = [
  "DRAFT",
  "CONFIGURING",
  "READY",
  "LIVE",
  "COMPLETED",
] as const satisfies readonly EventStatus[];
