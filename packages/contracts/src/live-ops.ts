import { z } from "zod";

import { EventStatus } from "./events.js";
import { Incident, IncidentKind } from "./streams.js";

/** `stream.status`: the latest stream check (docs/04 section 5). */
export const LiveOpsStreamStatus = z.object({
  ok: z.boolean(),
  checkedAt: z.iso.datetime(),
  latencyMs: z.number().int().nonnegative(),
  /**
   * Why the check failed, in words for staff: the stream did not answer,
   * or it answered but has stopped or ended (FR-ST-2). Null when it passed.
   */
  failure: z.string().nullable(),
});
export type LiveOpsStreamStatus = z.infer<typeof LiveOpsStreamStatus>;

/**
 * `audience.updated`: attendees watching now (a heartbeat this minute or
 * the last), the most in any one minute so far, and how many have
 * registered, as the report counts them (#2).
 */
export const LiveOpsAudience = z.object({
  current: z.number().int().nonnegative(),
  peak: z.number().int().nonnegative(),
  registered: z.number().int().nonnegative(),
});
export type LiveOpsAudience = z.infer<typeof LiveOpsAudience>;

/** `rates.updated`: what arrived in the last 60 seconds. */
export const LiveOpsRates = z.object({
  messagesPerMinute: z.number().int().nonnegative(),
  questionsPerMinute: z.number().int().nonnegative(),
});
export type LiveOpsRates = z.infer<typeof LiveOpsRates>;

/** A key moment of the event: a status change or an incident. */
export const LiveOpsMoment = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("STATUS_CHANGED"),
    at: z.iso.datetime(),
    from: EventStatus,
    to: EventStatus,
  }),
  z.object({
    kind: z.enum(["INCIDENT_OPENED", "INCIDENT_RESOLVED"]),
    at: z.iso.datetime(),
    incidentId: z.uuid(),
    incidentKind: IncidentKind,
  }),
  /** The holding slate went up in place of the stream, or came down. */
  z.object({
    kind: z.enum(["HOLD_STARTED", "HOLD_ENDED"]),
    at: z.iso.datetime(),
  }),
  /**
   * FR-ST-5: attendees moved to the backup stream, by the team or
   * automatically (`automatic`), or back to the main one.
   */
  z.object({
    kind: z.enum(["BACKUP_STARTED", "BACKUP_ENDED"]),
    at: z.iso.datetime(),
    automatic: z.boolean(),
  }),
]);
export type LiveOpsMoment = z.infer<typeof LiveOpsMoment>;

/**
 * `GET /events/:id/live-ops` and the stream's `snapshot` (FR-RN-7): the
 * whole operations room at once.
 */
export const LiveOps = z.object({
  event: z.object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    status: EventStatus,
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    /** Times are shown in the event's zone, as in Launch Control. */
    timeZone: z.string(),
    /**
     * FR-RN-9: while live, attendees see the holding slate instead of the
     * stream, until the team takes it down.
     */
    onHold: z.boolean(),
    /**
     * FR-ST-5: while live, attendees watch the backup stream, moved there
     * when the main one went down or by the team, until the team moves them
     * back.
     */
    onBackup: z.boolean(),
    /** What the team expected, to compare the audience with (#2). */
    expectedAttendance: z.int().nullable(),
  }),
  stream: LiveOpsStreamStatus.nullable(),
  /**
   * FR-ST-5: the backup stream's latest check, while the event has one
   * (`backup_stream.status` brings each new one). Null without a backup,
   * or before its first check.
   */
  backupStream: LiveOpsStreamStatus.nullable(),
  audience: LiveOpsAudience.extend({
    /** Viewers per minute since the event started (or since the first). */
    series: z.array(
      z.object({
        minute: z.iso.datetime(),
        viewers: z.number().int().nonnegative(),
      }),
    ),
  }),
  rates: LiveOpsRates,
  /** Open incidents, the most recently opened first. */
  incidents: z.array(Incident),
  /** Oldest first. */
  timeline: z.array(LiveOpsMoment),
  /** When these figures were read. */
  at: z.iso.datetime(),
});
export type LiveOps = z.infer<typeof LiveOps>;

/**
 * `PUT /events/:id/hold` (FR-RN-9): put the holding slate up in place of a
 * live event's stream, at once and for every attendee, or take it down. An
 * emergency switch: it sets the state asked for, so asking twice is
 * harmless, and needs no version.
 */
export const PutHoldRequest = z.object({ onHold: z.boolean() });
export type PutHoldRequest = z.infer<typeof PutHoldRequest>;

/** Whether attendees see the holding slate, and since when. */
export const HoldState = z.object({
  onHold: z.boolean(),
  since: z.iso.datetime().nullable(),
});
export type HoldState = z.infer<typeof HoldState>;

/**
 * `PUT /events/:id/backup` (FR-ST-5): move a live event's attendees to its
 * backup stream, or back to the main one. Like the holding slate's switch,
 * it sets the state asked for, so asking twice is harmless.
 */
export const PutBackupRequest = z.object({ onBackup: z.boolean() });
export type PutBackupRequest = z.infer<typeof PutBackupRequest>;

/** Whether attendees watch the backup stream, and since when. */
export const BackupState = z.object({
  onBackup: z.boolean(),
  since: z.iso.datetime().nullable(),
});
export type BackupState = z.infer<typeof BackupState>;
