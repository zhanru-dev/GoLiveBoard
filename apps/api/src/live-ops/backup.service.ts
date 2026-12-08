import { Inject, Injectable } from "@nestjs/common";
import type { BackupState } from "@goliveboard/contracts";

import { recordAudit } from "../audit/audit.js";
import type { Actor } from "../auth/actor.js";
import { PRISMA } from "../database/prisma.js";
import { lockWritableEvent } from "../events/event-lock.queries.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";

/**
 * FR-ST-5: which stream a live event's attendees watch. The team moves them
 * to the backup or back from the operations room; the stream monitor moves
 * them to it when the main stream goes down (streams/backup-move.ts).
 */
@Injectable()
export class BackupService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly signals: RealtimeSignals,
  ) {}

  /**
   * Sets the state asked for, with its audit entry and the signal that
   * switches the watch pages. Already so, it changes and records nothing.
   *
   * @throws DomainError NOT_FOUND, EVENT_ARCHIVED, `EVENT_NOT_LIVE` (409),
   * or `BACKUP_STREAM_NOT_SET` (409) to move to a backup there is not
   */
  async set(
    actor: Actor,
    eventId: string,
    onBackup: boolean,
  ): Promise<BackupState> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await lockWritableEvent(tx, actor.workspaceId, eventId);
      if (locked.status !== "LIVE") {
        throw new DomainError("EVENT_NOT_LIVE", {
          detail:
            "Attendees can be moved between streams only while the event is live.",
        });
      }
      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { slug: true, onBackupSince: true, backupStreamUrl: true },
      });
      if (onBackup && event.backupStreamUrl === null) {
        throw new DomainError("BACKUP_STREAM_NOT_SET");
      }
      if ((event.onBackupSince !== null) === onBackup) {
        return stateOf(event.onBackupSince);
      }
      const since = onBackup ? this.clock.now() : null;
      await tx.event.update({
        where: { id: eventId },
        data: { onBackupSince: since },
      });
      await recordAudit(tx, actor, {
        action: onBackup ? "event.backup_started" : "event.backup_ended",
        targetType: "event",
        targetId: eventId,
        eventId,
        before: { onBackup: !onBackup },
        after: { onBackup, automatic: false },
      });
      await this.signals.statusChanged(tx, eventId, event.slug, "LIVE");
      return stateOf(since);
    });
  }
}

function stateOf(since: Date | null): BackupState {
  return { onBackup: since !== null, since: since?.toISOString() ?? null };
}
