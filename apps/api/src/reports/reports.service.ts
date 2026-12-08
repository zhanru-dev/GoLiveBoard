import { Inject, Injectable } from "@nestjs/common";
import type {
  EventReport,
  Incident,
  OverviewEvent,
  OverviewQuery,
  WorkspaceOverview,
} from "@goliveboard/contracts";
import { z } from "zod";

import type { Actor } from "../auth/actor.js";
import { PRISMA } from "../database/prisma.js";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { backupPeriods } from "./domain/backup-periods.js";
import { overviewSpan, summariseOverview } from "./domain/overview.js";
import { recordReport, StoredReport } from "./report-store.js";

const MINUTE_MS = 60_000;
/** What an audit entry of a move between streams says of who made it. */
const Automatic = z.object({ automatic: z.boolean() });

/**
 * The post-event report (FR-RC-3). The audience figures were fixed when
 * the event completed (their minutes are deleted 30 days later); the rest
 * is read from the event's records each time, so a question marked
 * answered after the event still counts.
 */
@Injectable()
export class ReportsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** @throws DomainError NOT_FOUND, REPORT_NOT_AVAILABLE */
  async report(actor: Actor, eventId: string): Promise<EventReport> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, workspaceId: actor.workspaceId },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        startsAt: true,
        endsAt: true,
        timeZone: true,
        completedAt: true,
        expectedAttendance: true,
      },
    });
    if (event === null) {
      throw new DomainError("NOT_FOUND");
    }
    const stored = await this.stored(
      eventId,
      // Completed, or archived after completing (not after a cancellation).
      event.completedAt !== null || event.status === "COMPLETED",
    );
    const audience = StoredReport.parse(stored.data);
    const [
      registered,
      verified,
      asked,
      answered,
      messages,
      incidents,
      polls,
      moves,
    ] = await Promise.all([
      this.prisma.attendee.count({ where: { eventId } }),
      this.prisma.attendee.count({
        where: { eventId, verifiedAt: { not: null } },
      }),
      this.prisma.question.count({ where: { eventId } }),
      this.prisma.question.count({ where: { eventId, status: "ANSWERED" } }),
      this.prisma.$queryRaw<{ minute: Date; messages: number }[]>`
          SELECT date_trunc('minute', created_at) AS minute,
                 count(*)::int AS messages
          FROM chat_messages WHERE event_id = ${eventId}::uuid
          GROUP BY 1`,
      this.incidents(eventId),
      this.prisma.poll.findMany({
        where: { eventId, status: "CLOSED" },
        orderBy: [{ openedAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          question: true,
          options: {
            select: { label: true, voteCount: true },
            orderBy: { position: "asc" },
          },
        },
      }),
      this.prisma.auditEntry.findMany({
        where: {
          eventId,
          action: { in: ["event.backup_started", "event.backup_ended"] },
        },
        select: { action: true, createdAt: true, after: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);
    const perMinute = new Map(
      messages.map(({ minute, messages: count }) => [minute.getTime(), count]),
    );
    return {
      event: {
        id: event.id,
        slug: event.slug,
        title: event.title,
        status: event.status,
        timeZone: event.timeZone,
        startsAt: event.startsAt.toISOString(),
        endsAt: event.endsAt.toISOString(),
        expectedAttendance: event.expectedAttendance,
      },
      generatedAt: stored.generatedAt.toISOString(),
      funnel: { registered, verified, attended: audience.attended },
      audience: {
        peak: audience.peak,
        average: audience.average,
        series: audience.series.map(({ minute, viewers }) => {
          const start = Date.parse(minute);
          return {
            minute,
            viewers,
            messages: perMinute.get(start) ?? 0,
            incident: incidents.some(
              (incident) =>
                Date.parse(incident.openedAt) < start + MINUTE_MS &&
                (incident.resolvedAt === null ||
                  Date.parse(incident.resolvedAt) > start),
            ),
          };
        }),
      },
      incidents,
      backupPeriods: backupPeriods(
        moves.map((entry) => ({
          toBackup: entry.action === "event.backup_started",
          at: entry.createdAt,
          automatic: Automatic.safeParse(entry.after).data?.automatic ?? false,
        })),
        event.completedAt ?? stored.generatedAt,
      ),
      questions: { asked, answered },
      chat: {
        messages: messages.reduce((sum, { messages: count }) => sum + count, 0),
      },
      polls: polls.map((poll) => ({
        id: poll.id,
        question: poll.question,
        totalVotes: poll.options.reduce(
          (sum, { voteCount }) => sum + voteCount,
          0,
        ),
        options: poll.options.map(({ label, voteCount }) => ({
          label,
          votes: voteCount,
        })),
      })),
    };
  }

  /**
   * The workspace's completed events that started in a span, with their
   * reports' figures, totals and months. Every role may read it.
   */
  async overview(
    actor: Actor,
    query: OverviewQuery,
  ): Promise<WorkspaceOverview> {
    const span = overviewSpan(query, this.clock.now());
    // By the day each event started in its own time zone.
    const startedIn = Prisma.sql`(e.starts_at AT TIME ZONE e.time_zone)::date
      BETWEEN ${span.from}::date AND ${span.to}::date`;
    // An event that completed before reports were stored gets one now, as
    // its own report would.
    const missing = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT e.id FROM events e
      LEFT JOIN event_reports r ON r.event_id = e.id
      WHERE e.workspace_id = ${actor.workspaceId}::uuid
        AND e.completed_at IS NOT NULL
        AND ${startedIn}
        AND r.event_id IS NULL`;
    for (const { id } of missing) {
      await this.prisma.$transaction(async (tx) => {
        await recordReport(tx, id, this.clock.now());
      });
    }
    const rows = await this.prisma.$queryRaw<
      (Omit<OverviewEvent, "startsAt"> & { startsAt: Date })[]
    >`
      SELECT e.id, e.title, e.starts_at AS "startsAt",
        to_char(e.starts_at AT TIME ZONE e.time_zone, 'YYYY-MM-DD') AS date,
        (SELECT count(*) FROM attendees a WHERE a.event_id = e.id)::int
          AS registered,
        (SELECT count(*) FROM attendees a
          WHERE a.event_id = e.id AND a.verified_at IS NOT NULL)::int
          AS verified,
        coalesce((r.data->>'attended')::int, 0) AS attended,
        coalesce((r.data->>'peak')::int, 0) AS "peakAudience",
        (SELECT count(*) FROM questions q WHERE q.event_id = e.id)::int
          AS "questionsAsked",
        (SELECT count(*) FROM questions q
          WHERE q.event_id = e.id AND q.status = 'ANSWERED')::int
          AS "questionsAnswered",
        (SELECT count(*) FROM chat_messages m WHERE m.event_id = e.id)::int
          AS "chatMessages",
        (SELECT count(*) FROM incidents i WHERE i.event_id = e.id)::int
          AS incidents
      FROM events e
      LEFT JOIN event_reports r ON r.event_id = e.id
      WHERE e.workspace_id = ${actor.workspaceId}::uuid
        AND e.completed_at IS NOT NULL
        AND ${startedIn}`;
    return summariseOverview(
      span,
      rows.map((row) => ({ ...row, startsAt: row.startsAt.toISOString() })),
    );
  }

  /**
   * The stored part. An event that completed before reports were stored
   * gets it now: its minutes are still there, as they are deleted only 30
   * days after a report.
   */
  private async stored(eventId: string, completed: boolean) {
    const found = await this.prisma.eventReport.findUnique({
      where: { eventId },
    });
    if (found !== null) {
      return found;
    }
    if (!completed) {
      throw new DomainError("REPORT_NOT_AVAILABLE");
    }
    await this.prisma.$transaction(async (tx) => {
      await recordReport(tx, eventId, this.clock.now());
    });
    return this.prisma.eventReport.findUniqueOrThrow({ where: { eventId } });
  }

  private async incidents(eventId: string): Promise<Incident[]> {
    const rows = await this.prisma.incident.findMany({
      where: { eventId },
      orderBy: [{ openedAt: "asc" }, { id: "asc" }],
    });
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      openedAt: row.openedAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    }));
  }
}
