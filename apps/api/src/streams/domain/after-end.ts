import type { StreamAfterEnd } from "@goliveboard/contracts";

import type { PlaylistKind } from "./playlist-verdict.js";

export interface LatestCheck {
  readonly ok: boolean;
  readonly playlist: PlaylistKind | null;
  readonly checkedAt: Date;
}

/**
 * Whether a completed event's stream is still running at the provider
 * (#11, the owner's walkthrough, December 2026: completing the event takes
 * it off attendees' screens, but the encoder keeps sending it, and the
 * provider may keep billing, until someone stops it there).
 *
 * - CHECKING: no check yet since it completed, while it is still checked.
 * - STILL_LIVE: the latest check since then found a live playlist moving.
 * - STOPPED: it found the stream gone, ended or stopped.
 * - NONE: nothing to say: no check came, or the stream is a recording,
 *   which nobody streams.
 */
export function afterEndState(
  completedAt: Date,
  checkingUntil: Date,
  latest: LatestCheck | null,
  now: Date,
): StreamAfterEnd["state"] {
  if (latest === null || latest.checkedAt <= completedAt) {
    return now < checkingUntil ? "CHECKING" : "NONE";
  }
  if (latest.playlist === "RECORDING") {
    return "NONE";
  }
  return latest.ok && latest.playlist === "LIVE" ? "STILL_LIVE" : "STOPPED";
}
