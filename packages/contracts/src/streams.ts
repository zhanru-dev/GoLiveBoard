import { z } from "zod";

import { pageOf } from "./pagination.js";

const STREAM_URL_MAX_LENGTH = 2_048;

/**
 * FR-ST-1: an `https` URL without credentials. Whether its host resolves to
 * a public address is checked by the API, and again on every fetch, because
 * DNS answers can change.
 */
export const StreamUrl = z
  .url({ protocol: /^https$/, error: "Enter an https:// URL" })
  .max(STREAM_URL_MAX_LENGTH)
  // "https://user:secret@host/…": an "@" before the path means credentials.
  // (Checked on the text: contracts also run where no URL class is typed.)
  .refine((value) => !/^https:\/\/[^/?#]*@/i.test(value), {
    error: "The URL must not contain a user name or password",
  });

/** Body of `PUT /events/:id/stream`. */
export const SetStreamRequest = z.object({
  url: StreamUrl,
  /**
   * FR-ST-5: a backup stream's URL; null takes it away, and leaving it out
   * keeps the one set.
   */
  backupUrl: StreamUrl.nullable().optional(),
});
export type SetStreamRequest = z.infer<typeof SetStreamRequest>;

/** The event's main stream, or its backup (FR-ST-5). */
export const StreamRole = z.enum(["MAIN", "BACKUP"]);
export type StreamRole = z.infer<typeof StreamRole>;

/** One fetch of the stream manifest (FR-ST-2). */
export const StreamCheck = z.object({
  id: z.uuid(),
  role: StreamRole,
  url: z.string(),
  checkedAt: z.iso.datetime(),
  ok: z.boolean(),
  /** Null when no HTTP response arrived. */
  httpStatus: z.int().nullable(),
  latencyMs: z.int().min(0),
  /** Why the check failed, e.g. "Timed out after 5 seconds". */
  failure: z.string().nullable(),
});
export type StreamCheck = z.infer<typeof StreamCheck>;

export const StreamCheckPage = pageOf(StreamCheck);

/**
 * `GET /events/:id/stream/after-end` (#11): once the event has completed,
 * whether its stream is still running at the provider, which may still be
 * billing for it. Checked for 30 minutes after the end.
 */
export const StreamAfterEndState = z.enum([
  "NONE",
  "CHECKING",
  "STILL_LIVE",
  "STOPPED",
]);
export type StreamAfterEndState = z.infer<typeof StreamAfterEndState>;

export const StreamAfterEnd = z.object({
  state: StreamAfterEndState,
  /** The stream checked, to name its provider and where to stop it. */
  url: z.string().nullable(),
  /** The latest check since the event completed. */
  checkedAt: z.iso.datetime().nullable(),
  /** Until when the stream is checked after the end. */
  checkingUntil: z.iso.datetime().nullable(),
  /**
   * FR-ST-5: the backup stream, judged the same way, if the completed event
   * has one: its encoder runs, and its provider may bill, on its own. Left
   * out by older APIs.
   */
  backup: z
    .object({
      state: StreamAfterEndState,
      url: z.string(),
      checkedAt: z.iso.datetime().nullable(),
    })
    .nullable()
    .default(null),
});
export type StreamAfterEnd = z.infer<typeof StreamAfterEnd>;
export type StreamCheckPage = z.infer<typeof StreamCheckPage>;

export const IncidentKind = z.enum(["STREAM_UNREACHABLE"]);
export type IncidentKind = z.infer<typeof IncidentKind>;

/** Opened by two failed checks in a row, resolved by two successes. */
export const Incident = z.object({
  id: z.uuid(),
  kind: IncidentKind,
  openedAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
});
export type Incident = z.infer<typeof Incident>;
