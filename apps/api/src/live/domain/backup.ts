import type { EventStatus } from "@goliveboard/contracts";

import { isOnHold } from "./hold.js";

/**
 * How recent the backup's last good check must be for attendees to be
 * moved to it: three check slots. An older one says nothing about now.
 */
export const BACKUP_CHECK_FRESH_MS = 90_000;

export interface Streams {
  readonly status: EventStatus;
  readonly onHoldSince: Date | null;
  readonly onBackupSince: Date | null;
  readonly streamUrl: string | null;
  readonly backupStreamUrl: string | null;
}

/**
 * Whether attendees watch the backup stream (FR-ST-5): only while the event
 * is live, and while it has one. A move left set when the event ends, or
 * once the backup is taken away, means nothing.
 */
export function isOnBackup(
  event: Pick<Streams, "status" | "onBackupSince" | "backupStreamUrl">,
): boolean {
  return (
    event.status === "LIVE" &&
    event.onBackupSince !== null &&
    event.backupStreamUrl !== null
  );
}

/**
 * The stream attendees are given (FR-RN-1, FR-RN-9, FR-ST-5): none unless
 * the event is live and not on hold; the backup while they are on it;
 * otherwise the main one.
 */
export function watchedStreamUrl(event: Streams): string | null {
  if (event.status !== "LIVE" || isOnHold(event)) {
    return null;
  }
  return isOnBackup(event) ? event.backupStreamUrl : event.streamUrl;
}

/**
 * FR-ST-5, decided with the owner (docs/design/backup-stream.md): when a
 * check of the main stream fails, attendees move to the backup at once if
 * the event is live, they are not on it already, and the backup's latest
 * check passed within {@link BACKUP_CHECK_FRESH_MS}. Never back: that is
 * the team's call.
 */
export function movesToBackup(input: {
  readonly status: EventStatus;
  readonly onBackupSince: Date | null;
  readonly backupStreamUrl: string | null;
  readonly latestBackupCheck: {
    readonly ok: boolean;
    readonly checkedAt: Date;
  } | null;
  readonly now: Date;
}): boolean {
  const check = input.latestBackupCheck;
  return (
    input.status === "LIVE" &&
    input.onBackupSince === null &&
    input.backupStreamUrl !== null &&
    check !== null &&
    check.ok &&
    input.now.getTime() - check.checkedAt.getTime() <= BACKUP_CHECK_FRESH_MS
  );
}
