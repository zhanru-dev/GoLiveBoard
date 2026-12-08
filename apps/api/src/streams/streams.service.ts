import { Inject, Injectable } from "@nestjs/common";
import type {
  StreamAfterEnd,
  EventDetail,
  Incident,
  PageQuery,
  StreamCheckPage,
  StreamCheckRequestedPayload,
} from "@goliveboard/contracts";
import { z } from "zod";

import { auditableUrl } from "../audit/redact.js";
import { recordAudit } from "../audit/audit.js";
import type { Actor } from "../auth/actor.js";
import { PRISMA } from "../database/prisma.js";
import { lockWritableEvent } from "../events/event-lock.queries.js";
import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { assertDemoStream } from "../demo/demo-workspace.js";
import { EventsService } from "../events/events.service.js";
import type {
  Prisma,
  PrismaClient,
  StreamRole,
} from "../generated/prisma/client.js";
import { decodeCursor, encodeCursor } from "../http/cursor.js";
import { SafeHttpClient, SafeHttpError } from "../net/safe-http.js";
import { writeOutbox } from "../outbox/outbox.js";
import { RATE_LIMITS, RateLimiter } from "../rate-limit/rate-limiter.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { isOnBackup, watchedStreamUrl } from "../live/domain/backup.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { afterEndState } from "./domain/after-end.js";
import { AFTER_END_MS } from "./domain/stream-schedule.js";

const CheckPosition = z.object({ checkedAt: z.iso.datetime(), id: z.uuid() });

/** FR-ST-1 and FR-ST-2, as staff see them. */
@Injectable()
export class StreamsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly http: SafeHttpClient,
    private readonly events: EventsService,
    private readonly rateLimiter: RateLimiter,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly signals: RealtimeSignals,
  ) {}

  /**
   * Sets the stream URL and asks the worker to check it at once, so Launch
   * Control shows a result within seconds instead of at the next scheduled
   * check. The host must resolve only to public addresses (SSRF); the
   * worker checks again on every fetch, because DNS answers can change.
   *
   * FR-ST-5: with `backupUrl`, a backup stream's URL is set (null takes it
   * away; left out, the one set stays). It must be another stream.
   */
  async setStream(
    actor: Actor,
    eventId: string,
    url: string,
    backupUrl?: string | null,
  ): Promise<EventDetail> {
    assertDemoStream(actor.workspaceId, url, this.config.demo.streamUrl);
    await this.assertFetchable(url, "url");
    if (typeof backupUrl === "string") {
      assertDemoStream(
        actor.workspaceId,
        backupUrl,
        this.config.demo.streamUrl,
      );
      await this.assertFetchable(backupUrl, "backupUrl");
    }
    return this.prisma.$transaction(async (tx) => {
      await lockWritableEvent(tx, actor.workspaceId, eventId);
      const before = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: {
          slug: true,
          status: true,
          streamUrl: true,
          backupStreamUrl: true,
          onHoldSince: true,
          onBackupSince: true,
        },
      });
      const backup =
        backupUrl === undefined ? before.backupStreamUrl : backupUrl;
      if (backup === url) {
        throw new DomainError("VALIDATION_FAILED", {
          errors: [
            {
              path: backupUrl === undefined ? "url" : "backupUrl",
              code: "same_as_main",
              message:
                "The backup stream must be another stream than the main one",
            },
          ],
        });
      }
      const now = this.clock.now();
      await tx.event.update({
        where: { id: eventId },
        data: {
          streamUrl: url,
          backupStreamUrl: backup,
          // Without a backup, attendees cannot be on it (FR-ST-5).
          ...(backup === null && { onBackupSince: null }),
          version: { increment: 1 },
          updatedAt: now,
        },
      });
      await recordAudit(tx, actor, {
        action: "event.stream_set",
        targetType: "event",
        targetId: eventId,
        eventId,
        // Without credentials or the query string: tokens live there.
        before: {
          streamUrl: auditableUrl(before.streamUrl),
          backupStreamUrl: auditableUrl(before.backupStreamUrl),
        },
        after: {
          streamUrl: auditableUrl(url),
          backupStreamUrl: auditableUrl(backup),
        },
      });
      // FR-ST-5: a backup taken away while attendees watch it moves them
      // back to the main stream: a move like the team's, in the timeline
      // and the report (their pages are told below).
      if (backup === null && isOnBackup(before)) {
        await recordAudit(tx, actor, {
          action: "event.backup_ended",
          targetType: "event",
          targetId: eventId,
          eventId,
          before: { onBackup: true },
          after: { onBackup: false, automatic: false },
        });
      }
      // While live, attendees' pages are told when the stream they are given
      // changes (the main one, or the backup while they watch it), and fetch
      // it without a reload; one they are not given changes nothing for them.
      const after = {
        ...before,
        streamUrl: url,
        backupStreamUrl: backup,
        onBackupSince: backup === null ? null : before.onBackupSince,
      };
      if (watchedStreamUrl(after) !== watchedStreamUrl(before)) {
        await this.signals.statusChanged(
          tx,
          eventId,
          before.slug,
          before.status,
        );
      }
      await this.requestCheckIn(tx, actor, eventId, now);
      return this.events.getWith(tx, actor, eventId);
    });
  }

  /**
   * "Check now". Readiness needs a successful check under 5 minutes old,
   * and scheduled checks only start an hour before the event, so staff can
   * ask for one whenever they want to move the event to READY.
   */
  async requestCheck(actor: Actor, eventId: string): Promise<void> {
    // Only after the event is known to be the actor's: otherwise anyone who
    // learned an event ID could use up its allowance from another workspace.
    await this.assertEventVisible(actor, eventId);
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.streamCheckPerEvent,
      `${actor.workspaceId}:${eventId}`,
    );
    await this.prisma.$transaction(async (tx) => {
      await lockWritableEvent(tx, actor.workspaceId, eventId);
      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { streamUrl: true },
      });
      if (event.streamUrl === null) {
        throw new DomainError("STREAM_NOT_SET");
      }
      await this.requestCheckIn(tx, actor, eventId, this.clock.now());
    });
  }

  /** Most recent first, cursor-paginated. */
  async listChecks(
    actor: Actor,
    eventId: string,
    query: PageQuery,
  ): Promise<StreamCheckPage> {
    await this.assertEventVisible(actor, eventId);
    const after =
      query.cursor === undefined
        ? undefined
        : decodeCursor(query.cursor, CheckPosition);
    const rows = await this.prisma.streamCheck.findMany({
      where: {
        eventId,
        ...(after !== undefined && {
          OR: [
            { checkedAt: { lt: new Date(after.checkedAt) } },
            { checkedAt: new Date(after.checkedAt), id: { lt: after.id } },
          ],
        }),
      },
      orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({
        id: row.id,
        role: row.role,
        url: row.url,
        checkedAt: row.checkedAt.toISOString(),
        ok: row.ok,
        httpStatus: row.httpStatus,
        latencyMs: row.latencyMs,
        failure: row.failure,
      })),
      nextCursor:
        rows.length > query.limit && last !== undefined
          ? encodeCursor({
              checkedAt: last.checkedAt.toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  /** Every incident of the event, the most recently opened first. */
  async listIncidents(actor: Actor, eventId: string): Promise<Incident[]> {
    await this.assertEventVisible(actor, eventId);
    const rows = await this.prisma.incident.findMany({
      where: { eventId },
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
    });
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      openedAt: row.openedAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    }));
  }

  private async requestCheckIn(
    tx: Prisma.TransactionClient,
    actor: Actor,
    eventId: string,
    now: Date,
  ): Promise<void> {
    const payload: StreamCheckRequestedPayload = {
      eventId,
      requestedAt: now.toISOString(),
    };
    await writeOutbox(tx, {
      workspaceId: actor.workspaceId,
      type: "stream.check_requested",
      payload,
    });
    // So Launch Control can say a check is under way until one lands. Not
    // a change to the event: no new version, nothing to audit.
    await tx.event.update({
      where: { id: eventId },
      data: { streamCheckRequestedAt: now },
    });
  }

  private async assertFetchable(
    url: string,
    path: "url" | "backupUrl",
  ): Promise<void> {
    try {
      await this.http.assertFetchable(url);
    } catch (error) {
      if (!(error instanceof SafeHttpError)) {
        throw error;
      }
      throw new DomainError("VALIDATION_FAILED", {
        errors: [
          {
            path,
            code: error.reason.toLowerCase(),
            message: error.message,
          },
        ],
      });
    }
  }

  /**
   * #11: once the event has completed, whether its stream still runs at the
   * provider, from the checks made since (afterEndState); and its backup's
   * (FR-ST-5), each from its own checks.
   *
   * @throws DomainError NOT_FOUND for an event outside the workspace
   */
  async afterEnd(actor: Actor, eventId: string): Promise<StreamAfterEnd> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, workspaceId: actor.workspaceId },
      select: {
        status: true,
        completedAt: true,
        streamUrl: true,
        backupStreamUrl: true,
      },
    });
    if (event === null) {
      throw new DomainError("NOT_FOUND");
    }
    const { completedAt, streamUrl: url, backupStreamUrl } = event;
    if (event.status !== "COMPLETED" || completedAt === null || url === null) {
      return {
        state: "NONE",
        url,
        checkedAt: null,
        checkingUntil: null,
        backup: null,
      };
    }
    const checkingUntil = new Date(completedAt.getTime() + AFTER_END_MS);
    const now = this.clock.now();
    const judge = async (role: StreamRole, checked: string) => {
      const latest = await this.prisma.streamCheck.findFirst({
        where: { eventId, role, url: checked, checkedAt: { gt: completedAt } },
        orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
        select: { ok: true, playlist: true, checkedAt: true },
      });
      return {
        state: afterEndState(completedAt, checkingUntil, latest, now),
        url: checked,
        checkedAt: latest?.checkedAt.toISOString() ?? null,
      };
    };
    const [main, backup] = await Promise.all([
      judge("MAIN", url),
      backupStreamUrl === null ? null : judge("BACKUP", backupStreamUrl),
    ]);
    return {
      ...main,
      checkingUntil: checkingUntil.toISOString(),
      backup,
    };
  }

  private async assertEventVisible(actor: Actor, eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, workspaceId: actor.workspaceId },
      select: { id: true },
    });
    if (event === null) {
      throw new DomainError("NOT_FOUND");
    }
  }
}
