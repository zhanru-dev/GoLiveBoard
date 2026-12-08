import type { EventReport } from "@goliveboard/contracts";

/** An audit entry of a move between streams (FR-ST-5), oldest first. */
export interface BackupMove {
  /** To the backup (`event.backup_started`), or back from it. */
  readonly toBackup: boolean;
  readonly at: Date;
  readonly automatic: boolean;
}

/**
 * When attendees watched the backup stream: each move to it paired with
 * the move back, or with the end of the live event (leaving the live state
 * ends the move without an entry of its own). A move to it while already
 * there, or back while not, changes nothing, as the moves themselves do.
 */
export function backupPeriods(
  moves: readonly BackupMove[],
  liveUntil: Date,
): EventReport["backupPeriods"] {
  const periods: EventReport["backupPeriods"] = [];
  let since: BackupMove | undefined;
  for (const move of moves) {
    if (move.toBackup) {
      since ??= move;
    } else if (since !== undefined) {
      periods.push(periodOf(since, move.at));
      since = undefined;
    }
  }
  if (since !== undefined) {
    periods.push(periodOf(since, liveUntil));
  }
  return periods;
}

function periodOf(since: BackupMove, until: Date) {
  return {
    from: since.at.toISOString(),
    to: (until < since.at ? since.at : until).toISOString(),
    automatic: since.automatic,
  };
}
