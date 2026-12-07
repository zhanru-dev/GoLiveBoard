import { describe, expect, it } from "vitest";

import type { MediaPlaylist } from "./hls.js";
import {
  judgePlaylist,
  type PreviousCheck,
  STOPPED_AFTER_MIN_MS,
} from "./playlist-verdict.js";

const at = (iso: string) => new Date(iso);
const live = (position: string, targetDurationS = 2): MediaPlaylist => ({
  ended: false,
  recording: false,
  targetDurationS,
  position,
});
const before = (
  playlist: PreviousCheck["playlist"],
  position: string | null,
  checkedAt = "2026-12-01T17:00:00.000Z",
): PreviousCheck => ({ playlist, position, checkedAt: at(checkedAt) });

describe("judgePlaylist (the owner's real-live test, December 2026)", () => {
  const now = at("2026-12-01T17:00:30.000Z");

  it("passes a live playlist that moved on", () => {
    expect(
      judgePlaylist(live("2 3 b.ts"), before("LIVE", "1 3 a.ts"), now),
    ).toEqual({
      ok: true,
      failure: null,
      playlist: "LIVE",
      position: "2 3 b.ts",
    });
  });

  it("fails a live playlist that has not changed since the last check", () => {
    expect(
      judgePlaylist(live("1 3 a.ts"), before("LIVE", "1 3 a.ts"), now),
    ).toEqual({
      ok: false,
      failure:
        "The live stream has stopped: its playlist has not changed for 30 s",
      playlist: "LIVE",
      position: "1 3 a.ts",
    });
  });

  it("gives a live playlist time to change: three target durations, and never less than 15 s", () => {
    const unchanged = (targetS: number, secondsAgo: number) =>
      judgePlaylist(
        live("1 3 a.ts", targetS),
        before(
          "LIVE",
          "1 3 a.ts",
          new Date(now.getTime() - secondsAgo * 1000).toISOString(),
        ),
        now,
      ).ok;

    // A second "Check now" right after the first.
    expect(unchanged(2, 3)).toBe(true);
    expect(unchanged(2, STOPPED_AFTER_MIN_MS / 1000 - 1)).toBe(true);
    expect(unchanged(2, STOPPED_AFTER_MIN_MS / 1000)).toBe(false);
    // 10-second segments: up to 30 s without a change is normal.
    expect(unchanged(10, 29)).toBe(true);
    expect(unchanged(10, 30)).toBe(false);
  });

  it("judges nothing as stopped on the first check, or after one that read no playlist", () => {
    expect(judgePlaylist(live("1 3 a.ts"), undefined, now).ok).toBe(true);
    expect(judgePlaylist(live("1 3 a.ts"), before(null, null), now).ok).toBe(
      true,
    );
  });

  it("compares only with a live playlist: one live again after it ended gets a check to move", () => {
    expect(
      judgePlaylist(live("9 3 z.ts"), before("ENDED", "9 3 z.ts"), now).ok,
    ).toBe(true);
    expect(
      judgePlaylist(live("9 3 z.ts"), before("RECORDING", "9 3 z.ts"), now).ok,
    ).toBe(true);
  });

  it("fails a live playlist that now says it has ended, and keeps failing it", () => {
    const ended = { ...live("9 3 z.ts"), ended: true };

    expect(judgePlaylist(ended, before("LIVE", "8 3 y.ts"), now)).toMatchObject(
      {
        ok: false,
        failure:
          "The live stream has ended: its playlist says no more is coming",
        playlist: "ENDED",
      },
    );
    expect(judgePlaylist(ended, before("ENDED", "9 3 z.ts"), now).ok).toBe(
      false,
    );
  });

  it("passes a recording, which never changes (the demo's sample video)", () => {
    const vod = { ...live("0 64 last.ts"), ended: true, recording: true };
    const endedFromTheStart = { ...live("0 64 last.ts"), ended: true };

    expect(judgePlaylist(vod, before("LIVE", "5 3 e.ts"), now)).toMatchObject({
      ok: true,
      playlist: "RECORDING",
    });
    expect(judgePlaylist(endedFromTheStart, undefined, now)).toMatchObject({
      ok: true,
      playlist: "RECORDING",
    });
    expect(
      judgePlaylist(endedFromTheStart, before("RECORDING", "0 64 last.ts"), now)
        .ok,
    ).toBe(true);
  });
});
