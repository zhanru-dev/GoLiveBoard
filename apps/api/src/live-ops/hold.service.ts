import { Inject, Injectable } from "@nestjs/common";
import type { HoldState } from "@goliveboard/contracts";

import { recordAudit } from "../audit/audit.js";
import type { Actor } from "../auth/actor.js";
import { PRISMA } from "../database/prisma.js";
import { lockWritableEvent } from "../events/event-lock.queries.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";

/**
 * FR-RN-9: the operations room's emergency switch. Attendees see the
 * holding slate instead of the stream at once, without anyone touching the
 * encoder, until the team takes it down (from Mudu's "close the picture on
 * the watch page", the owner's walkthrough, December 2026).
 */
@Injectable()
export class HoldService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly signals: RealtimeSignals,
  ) {}

  /**
   * Sets the state asked for, in one transaction with its audit entry and
   * the signal that switches the watch pages. Already so, it changes and
   * records nothing.
   *
   * @throws DomainError NOT_FOUND, EVENT_ARCHIVED, or `EVENT_NOT_LIVE` (409)
   */
  async set(
    actor: Actor,
    eventId: string,
    onHold: boolean,
  ): Promise<HoldState> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await lockWritableEvent(tx, actor.workspaceId, eventId);
      if (locked.status !== "LIVE") {
        throw new DomainError("EVENT_NOT_LIVE", {
          detail:
            "The holding slate can replace the stream only while the event is live.",
        });
      }
      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { slug: true, onHoldSince: true },
      });
      if ((event.onHoldSince !== null) === onHold) {
        return stateOf(event.onHoldSince);
      }
      const since = onHold ? this.clock.now() : null;
      await tx.event.update({
        where: { id: eventId },
        data: { onHoldSince: since },
      });
      await recordAudit(tx, actor, {
        action: onHold ? "event.hold_started" : "event.hold_ended",
        targetType: "event",
        targetId: eventId,
        eventId,
        before: { onHold: !onHold },
        after: { onHold },
      });
      // Every instance tells its watch pages, which reload what they show.
      await this.signals.statusChanged(tx, eventId, event.slug, "LIVE");
      return stateOf(since);
    });
  }
}

function stateOf(since: Date | null): HoldState {
  return { onHold: since !== null, since: since?.toISOString() ?? null };
}
