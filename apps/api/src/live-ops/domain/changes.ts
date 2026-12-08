import type { Incident } from "@goliveboard/contracts";

/** What the stream last told the browser. */
export interface Told {
  readonly status: string;
  /** FR-RN-9: whether attendees see the holding slate. */
  readonly onHold: boolean;
  /** FR-ST-5: whether attendees watch the backup stream. */
  readonly onBackup: boolean;
  /** The latest stream check sent, by when it was made. */
  readonly checkedAt: string | null;
  /** FR-ST-5: the same, for the backup stream. */
  readonly backupCheckedAt: string | null;
  /** Incident ID → whether it was sent as resolved. */
  readonly incidents: ReadonlyMap<string, boolean>;
}

export interface Now {
  readonly status: string;
  readonly onHold: boolean;
  readonly onBackup: boolean;
  readonly checkedAt: string | null;
  readonly backupCheckedAt: string | null;
  /** Every incident of the event. */
  readonly incidents: readonly Incident[];
}

export type Change =
  | { readonly kind: "SNAPSHOT" }
  | { readonly kind: "STREAM_STATUS" }
  | { readonly kind: "BACKUP_STREAM_STATUS" }
  | { readonly kind: "INCIDENT_OPENED"; readonly incident: Incident }
  | { readonly kind: "INCIDENT_RESOLVED"; readonly incident: Incident };

/**
 * What to send, from what the browser was told and what is true now
 * (docs/04 section 5). A status change, or the holding slate going up or
 * down, sends a whole snapshot, which carries the new state and the
 * timeline. An incident opened and resolved between two looks is sent as
 * both, in that order.
 */
export function changesBetween(told: Told, now: Now): Change[] {
  if (
    now.status !== told.status ||
    now.onHold !== told.onHold ||
    now.onBackup !== told.onBackup
  ) {
    return [{ kind: "SNAPSHOT" }];
  }
  const changes: Change[] = [];
  if (now.checkedAt !== null && now.checkedAt !== told.checkedAt) {
    changes.push({ kind: "STREAM_STATUS" });
  }
  if (
    now.backupCheckedAt !== null &&
    now.backupCheckedAt !== told.backupCheckedAt
  ) {
    changes.push({ kind: "BACKUP_STREAM_STATUS" });
  }
  const oldestFirst = [...now.incidents].sort((a, b) =>
    a.openedAt.localeCompare(b.openedAt),
  );
  for (const incident of oldestFirst) {
    const sentResolved = told.incidents.get(incident.id);
    if (sentResolved === undefined) {
      changes.push({ kind: "INCIDENT_OPENED", incident });
    }
    if (incident.resolvedAt !== null && sentResolved !== true) {
      changes.push({ kind: "INCIDENT_RESOLVED", incident });
    }
  }
  return changes;
}

/** What the browser has been told once `changes` are sent. */
export function toldAfter(now: Now): Told {
  return {
    status: now.status,
    onHold: now.onHold,
    onBackup: now.onBackup,
    checkedAt: now.checkedAt,
    backupCheckedAt: now.backupCheckedAt,
    incidents: new Map(
      now.incidents.map(({ id, resolvedAt }) => [id, resolvedAt !== null]),
    ),
  };
}
