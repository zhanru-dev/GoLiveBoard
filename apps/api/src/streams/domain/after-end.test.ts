import { describe, expect, it } from "vitest";

import { afterEndState, type LatestCheck } from "./after-end.js";

const at = (iso: string) => new Date(iso);
const completedAt = at("2026-12-01T19:00:00Z");
const until = at("2026-12-01T19:30:00Z");
const check = (
  changes: Partial<LatestCheck> & Pick<LatestCheck, "checkedAt">,
): LatestCheck => ({ ok: true, playlist: "LIVE", ...changes });

describe("afterEndState (#11)", () => {
  it("is checking until a check comes after the end, while it is checked", () => {
    expect(
      afterEndState(completedAt, until, null, at("2026-12-01T19:00:20Z")),
    ).toBe("CHECKING");
    // A check from before the end says nothing about after it.
    expect(
      afterEndState(
        completedAt,
        until,
        check({ checkedAt: at("2026-12-01T18:59:50Z") }),
        at("2026-12-01T19:00:20Z"),
      ),
    ).toBe("CHECKING");
    // No check came at all (a worker down): nothing to say.
    expect(afterEndState(completedAt, until, null, until)).toBe("NONE");
  });

  it("is still live when a check since the end found the live playlist moving", () => {
    expect(
      afterEndState(
        completedAt,
        until,
        check({ checkedAt: at("2026-12-01T19:00:30Z") }),
        at("2026-12-01T19:00:31Z"),
      ),
    ).toBe("STILL_LIVE");
  });

  it("is stopped when it found the stream gone, ended or stopped", () => {
    const now = at("2026-12-01T19:01:00Z");
    for (const latest of [
      check({
        checkedAt: at("2026-12-01T19:00:30Z"),
        ok: false,
        playlist: null,
      }),
      check({
        checkedAt: at("2026-12-01T19:00:30Z"),
        ok: false,
        playlist: "ENDED",
      }),
      check({
        checkedAt: at("2026-12-01T19:00:30Z"),
        ok: false,
        playlist: "LIVE",
      }),
    ]) {
      expect(afterEndState(completedAt, until, latest, now)).toBe("STOPPED");
    }
  });

  it("says nothing of a recording, which nobody streams", () => {
    expect(
      afterEndState(
        completedAt,
        until,
        check({ checkedAt: at("2026-12-01T19:00:30Z"), playlist: "RECORDING" }),
        at("2026-12-01T19:01:00Z"),
      ),
    ).toBe("NONE");
  });
});
