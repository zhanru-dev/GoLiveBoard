import { recordSystemAudit } from "../audit/audit.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { RealtimeSignals } from "../live/realtime-signals.js";

/**
 * The stream monitor's move, in its transaction and under the event's lock,
 * when the main stream's incident has just opened and movesToBackup said
 * yes: audited as the system's, and announced like the team's.
 */
export async function moveToBackupAutomatically(
  tx: Prisma.TransactionClient,
  signals: RealtimeSignals,
  event: {
    readonly id: string;
    readonly slug: string;
    readonly workspaceId: string;
  },
  at: Date,
): Promise<void> {
  await tx.event.update({
    where: { id: event.id },
    data: { onBackupSince: at },
  });
  await recordSystemAudit(tx, event.workspaceId, {
    action: "event.backup_started",
    targetType: "event",
    targetId: event.id,
    eventId: event.id,
    before: { onBackup: false },
    after: { onBackup: true, automatic: true },
  });
  await signals.statusChanged(tx, event.id, event.slug, "LIVE");
}
