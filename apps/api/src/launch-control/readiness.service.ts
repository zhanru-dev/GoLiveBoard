import { Inject, Injectable } from "@nestjs/common";
import type { Readiness } from "@goliveboard/contracts";

import type { Actor } from "../auth/actor.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { currentTask } from "./domain/current-task.js";
import { assessReadiness, STREAM_CHECK_FRESH_MS } from "./domain/readiness.js";
import { loadReadinessInput } from "./readiness-input.js";

/** FR-LC-2 to FR-LC-4: the readiness score as staff see it. */
@Injectable()
export class ReadinessService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async assess(actor: Actor, eventId: string): Promise<Readiness> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, workspaceId: actor.workspaceId },
      select: {
        id: true,
        status: true,
        startsAt: true,
        endsAt: true,
        streamCheckRequestedAt: true,
      },
    });
    if (event === null) {
      throw new DomainError("NOT_FOUND");
    }
    const now = this.clock.now();
    const input = await loadReadinessInput(this.prisma, eventId, now);
    const assessment = assessReadiness(input);
    // A check asked for is under way until one of the current URL lands
    // after it (any check answers it, a scheduled one included).
    const requested = event.streamCheckRequestedAt;
    const landed = input.latestStreamCheck?.checkedAt;
    const streamCheckPendingSince =
      requested !== null &&
      (landed === undefined || landed.getTime() < requested.getTime())
        ? requested
        : null;
    return {
      ...assessment,
      assessedAt: now.toISOString(),
      ...currentTask({
        status: event.status,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        now,
        canEdit: actor.role !== "ANALYST" && event.status !== "ARCHIVED",
        readiness: assessment,
        streamCheckPendingSince,
        streamCheckStale:
          input.latestStreamCheck?.ok === true &&
          now.getTime() - input.latestStreamCheck.checkedAt.getTime() >
            STREAM_CHECK_FRESH_MS,
      }),
    };
  }
}
