import { describe, expect, it } from "vitest";

import { backupPeriods, type BackupMove } from "./backup-periods.js";

const at = (time: string) => new Date(`2026-12-08T${time}Z`);
const move = (
  toBackup: boolean,
  time: string,
  automatic = false,
): BackupMove => ({ toBackup, at: at(time), automatic });
const END = at("01:30:00");

describe("backupPeriods", () => {
  it("is nothing when attendees never watched the backup", () => {
    expect(backupPeriods([], END)).toEqual([]);
  });

  it("pairs each move to the backup with the move back, saying who made it", () => {
    expect(
      backupPeriods(
        [
          move(true, "01:07:13", true),
          move(false, "01:09:21"),
          move(true, "01:12:00"),
          move(false, "01:14:00"),
        ],
        END,
      ),
    ).toEqual([
      {
        from: "2026-12-08T01:07:13.000Z",
        to: "2026-12-08T01:09:21.000Z",
        automatic: true,
      },
      {
        from: "2026-12-08T01:12:00.000Z",
        to: "2026-12-08T01:14:00.000Z",
        automatic: false,
      },
    ]);
  });

  it("ends a period nobody ended with the live event", () => {
    expect(backupPeriods([move(true, "01:07:13", true)], END)).toEqual([
      {
        from: "2026-12-08T01:07:13.000Z",
        to: "2026-12-08T01:30:00.000Z",
        automatic: true,
      },
    ]);
  });

  it("ignores a move to the backup while there, and back while not", () => {
    expect(
      backupPeriods(
        [
          move(false, "01:05:00"),
          move(true, "01:07:13", true),
          move(true, "01:08:00"),
          move(false, "01:09:21"),
          move(false, "01:10:00"),
        ],
        END,
      ),
    ).toEqual([
      {
        from: "2026-12-08T01:07:13.000Z",
        to: "2026-12-08T01:09:21.000Z",
        automatic: true,
      },
    ]);
  });

  it("never ends a period before it starts", () => {
    expect(backupPeriods([move(true, "01:31:00")], END)[0]?.to).toBe(
      "2026-12-08T01:31:00.000Z",
    );
  });
});
