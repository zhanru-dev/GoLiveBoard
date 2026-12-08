import { performance } from "node:perf_hooks";

import { Inject, Injectable } from "@nestjs/common";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import { PRISMA } from "../database/prisma.js";
import type {
  Prisma,
  PrismaClient,
  StreamRole,
} from "../generated/prisma/client.js";
import { isReadOnly } from "../events/domain/lifecycle.js";
import { lockEventForStreamCheck } from "../events/event-lock.queries.js";
import { SafeHttpClient } from "../net/safe-http.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import {
  CONSECUTIVE_CHECKS,
  incidentChange,
  type IncidentChange,
} from "./domain/incident-rule.js";
import { judgePlaylist } from "./domain/playlist-verdict.js";
import { movesToBackup } from "../live/domain/backup.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { moveToBackupAutomatically } from "./backup-move.js";
import { probeStream } from "./stream-probe.js";
import { describeSpan, inSpan } from "../observability/spans.js";
import { countStreamCheck } from "../observability/metrics.js";

export interface CheckOutcome {
  /** False when this slot was already checked or there is nothing to check. */
  readonly recorded: boolean;
  readonly incident: IncidentChange;
}

const SKIPPED: CheckOutcome = { recorded: false, incident: "NONE" };

/**
 * FR-ST-2: checks an event's stream, records the result and opens or
 * resolves the STREAM_UNREACHABLE incident. FR-ST-5: a backup stream, if
 * the event has one, is checked in the same slot and recorded beside it;
 * the incident is about the main stream.
 */
@Injectable()
export class StreamMonitor {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly http: SafeHttpClient,
    private readonly signals: RealtimeSignals,
    @InjectPinoLogger(StreamMonitor.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Checks the stream for one slot. Idempotent: the check is stored with its
   * slot, unique per event, so a job that runs twice (a retry after a crash,
   * or a scheduler tick and a relay both enqueuing it) records one check and
   * judges the incident once.
   *
   * Nothing is recorded for an archived event (FR-EV-4), including a check
   * that was already queued or running when the event was archived.
   */
  check(eventId: string, slot: Date): Promise<CheckOutcome> {
    return inSpan("stream.check", { "goliveboard.event_id": eventId }, () =>
      this.checkSlot(eventId, slot),
    );
  }

  private async checkSlot(eventId: string, slot: Date): Promise<CheckOutcome> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { status: true, streamUrl: true, backupStreamUrl: true },
    });
    if (event === null || isReadOnly(event.status)) {
      return SKIPPED;
    }
    const [main] = await Promise.all([
      event.streamUrl === null
        ? SKIPPED
        : this.checkStream(eventId, slot, "MAIN", event.streamUrl),
      event.backupStreamUrl === null
        ? SKIPPED
        : this.checkStream(eventId, slot, "BACKUP", event.backupStreamUrl),
    ]);
    return main;
  }

  /** One stream's check in the slot; only the main stream's opens incidents. */
  private async checkStream(
    eventId: string,
    slot: Date,
    role: StreamRole,
    url: string,
  ): Promise<CheckOutcome> {
    const started = performance.now();
    const result = await probeStream(this.http, url);
    const latencyMs = Math.round(performance.now() - started);
    const checkedAt = this.clock.now();
    let healthy = result.ok;
    // Set in the transaction, read after it (an object: a closure's write).
    const backup = { moved: false };

    const outcome = await this.prisma.$transaction(async (tx) => {
      // The event's row lock, the one transitions take (lockEvent). A check
      // is evidence for readiness, so like every other change readiness
      // reads it must not commit while a transition that already judged
      // readiness is still deciding; it waits, and lands after it. The same
      // lock judges one event's checks one at a time, so two checks that
      // finish together cannot both miss the second failure in a row.
      const locked = await lockEventForStreamCheck(tx, eventId);
      // The event may have been archived, or its URL replaced, while the
      // stream was fetched: the result must then not be stored.
      if (
        locked === undefined ||
        isReadOnly(locked.status) ||
        (role === "MAIN" ? locked.streamUrl : locked.backupStreamUrl) !== url
      ) {
        return SKIPPED;
      }
      // A playlist that answers may still have stopped or ended: judged
      // against the previous check of the same URL, under the same lock.
      const previous = await tx.streamCheck.findFirst({
        where: { eventId, role, url },
        orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
        select: { playlist: true, position: true, checkedAt: true },
      });
      const judged =
        result.media === null
          ? undefined
          : judgePlaylist(result.media, previous ?? undefined, checkedAt);
      healthy = judged?.ok ?? result.ok;
      const { count } = await tx.streamCheck.createMany({
        data: [
          {
            eventId,
            role,
            url,
            slot,
            checkedAt,
            latencyMs,
            ok: healthy,
            httpStatus: result.httpStatus,
            failure: judged?.failure ?? result.failure,
            playlist: judged?.playlist ?? null,
            position: judged?.position ?? null,
          },
        ],
        skipDuplicates: true,
      });
      if (count === 0) {
        return SKIPPED;
      }
      // After the end a stream that stops is what should happen: the
      // checks only say whether it did (stream-after-end.ts).
      const incident =
        locked.status === "COMPLETED" || role === "BACKUP"
          ? "NONE"
          : await this.updateIncident(tx, eventId, url, checkedAt);
      // FR-ST-5: a check of the main stream failed; attendees move to a
      // backup that plays, at once, under the same lock. Not waiting for
      // the incident (a second failed check, 30 s later): a move only
      // interrupts the picture briefly, and the backup is the same
      // broadcast, so a needless one costs little; the incident pages
      // people, and still waits (decided with the owner, 8 December 2026).
      if (role === "MAIN" && !healthy) {
        const latestBackupCheck =
          locked.backupStreamUrl === null
            ? null
            : await tx.streamCheck.findFirst({
                where: { eventId, role: "BACKUP", url: locked.backupStreamUrl },
                orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
                select: { ok: true, checkedAt: true },
              });
        if (
          movesToBackup({
            status: locked.status,
            onBackupSince: locked.onBackupSince,
            backupStreamUrl: locked.backupStreamUrl,
            latestBackupCheck,
            now: checkedAt,
          })
        ) {
          await moveToBackupAutomatically(
            tx,
            this.signals,
            { id: eventId, slug: locked.slug, workspaceId: locked.workspaceId },
            checkedAt,
          );
          backup.moved = true;
        }
      }
      return { recorded: true, incident };
    });
    describeSpan({
      "goliveboard.stream.role": role,
      "goliveboard.stream.healthy": healthy,
      "goliveboard.stream.latency_ms": latencyMs,
    });
    // The main stream's checks only: the alerts on failing checks are
    // about what attendees watch (docs/runbooks/stream-false-outages.md).
    if (role === "MAIN") {
      countStreamCheck(eventId, healthy);
    }
    if (backup.moved) {
      this.logger.info(
        { eventId },
        "Main stream down: attendees moved to the backup stream",
      );
    }
    if (outcome.incident !== "NONE") {
      this.logger.info(
        { eventId, incident: outcome.incident },
        outcome.incident === "OPEN"
          ? "Stream unreachable: incident opened"
          : "Stream reachable again: incident resolved",
      );
    }
    return outcome;
  }

  private async updateIncident(
    tx: Prisma.TransactionClient,
    eventId: string,
    url: string,
    checkedAt: Date,
  ): Promise<IncidentChange> {
    const recent = await tx.streamCheck.findMany({
      where: { eventId, url },
      orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
      take: CONSECUTIVE_CHECKS,
      select: { ok: true },
    });
    const open = await tx.incident.findFirst({
      where: { eventId, kind: "STREAM_UNREACHABLE", resolvedAt: null },
      select: { id: true },
    });
    const change = incidentChange(recent, open !== null);
    if (change === "OPEN") {
      await tx.incident.create({
        data: { eventId, kind: "STREAM_UNREACHABLE", openedAt: checkedAt },
      });
    } else if (change === "RESOLVE" && open !== null) {
      await tx.incident.update({
        where: { id: open.id },
        data: { resolvedAt: checkedAt },
      });
    }
    return change;
  }
}
