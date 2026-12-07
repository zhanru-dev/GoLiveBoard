import type { MediaPlaylist } from "./hls.js";

/** What a check found the playlist to be, kept for the next check. */
export type PlaylistKind = "LIVE" | "ENDED" | "RECORDING";

export interface PlaylistVerdict {
  readonly ok: boolean;
  readonly failure: string | null;
  readonly playlist: PlaylistKind;
  readonly position: string;
}

export interface PreviousCheck {
  readonly playlist: PlaylistKind | null;
  readonly position: string | null;
  readonly checkedAt: Date;
}

/**
 * A live playlist that plays changes at least every target duration; it
 * counts as stopped only after this many of them, or this long, without a
 * change, whichever is longer (a second "Check now" right after the first
 * must not find a healthy stream stopped).
 */
export const STOPPED_AFTER_TARGETS = 3;
export const STOPPED_AFTER_MIN_MS = 15_000;

/**
 * Judges a reachable playlist against the previous check of the same URL.
 *
 * - A recording (`PLAYLIST-TYPE:VOD`, or ended from the first check on)
 *   plays from its start: it passes, as before (the demo's sample video).
 * - A live playlist that now says it has ended fails: attendees' players
 *   stop (an encoder stopped on purpose, or a provider ending the stream).
 * - A live playlist that has not changed for long enough fails: attendees
 *   see the last picture, frozen (an encoder that crashed or lost its
 *   network, while the provider still answers).
 */
export function judgePlaylist(
  current: MediaPlaylist,
  previous: PreviousCheck | undefined,
  now: Date,
): PlaylistVerdict {
  const wasLive =
    previous?.playlist === "LIVE" || previous?.playlist === "ENDED";
  if (current.recording || (current.ended && !wasLive)) {
    return verdict(true, null, "RECORDING", current);
  }
  if (current.ended) {
    return verdict(
      false,
      "The live stream has ended: its playlist says no more is coming",
      "ENDED",
      current,
    );
  }
  if (previous?.playlist === "LIVE" && previous.position === current.position) {
    const sinceMs = now.getTime() - previous.checkedAt.getTime();
    const afterMs = Math.max(
      STOPPED_AFTER_MIN_MS,
      STOPPED_AFTER_TARGETS * (current.targetDurationS ?? 0) * 1000,
    );
    if (sinceMs >= afterMs) {
      return verdict(
        false,
        `The live stream has stopped: its playlist has not changed for ${String(Math.round(sinceMs / 1000))} s`,
        "LIVE",
        current,
      );
    }
  }
  return verdict(true, null, "LIVE", current);
}

function verdict(
  ok: boolean,
  failure: string | null,
  playlist: PlaylistKind,
  current: MediaPlaylist,
): PlaylistVerdict {
  return { ok, failure, playlist, position: current.position };
}
