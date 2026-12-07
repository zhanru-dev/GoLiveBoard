import { Inject, Injectable } from "@nestjs/common";
import type { AttendeeStatus, EventStatus } from "@goliveboard/contracts";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import { lockEventById } from "../events/event-lock.queries.js";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { timeChangeEmail } from "./attendee-emails.js";
import { AttendeeMail } from "./attendee-mail.js";
import { admitsAttendance } from "./domain/admission.js";
import { isRemindable } from "./domain/reminders.js";
import { hasLiveInvitation } from "./invitation.queries.js";

/** Notices sent per query; the next run goes on. */
const BATCH = 500;

export interface TimeChange {
  readonly eventId: string;
  /** The event's status as it was changed. */
  readonly status: EventStatus;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly startMoved: boolean;
  /** Whoever changed the time asked for attendees to be told. */
  readonly notify: boolean;
  readonly now: Date;
}

/**
 * What a change of an event's time does to its attendees (FR-EV-5). Call in
 * the transaction that changes the time, which holds the event's row.
 *
 * - Emails not yet sent about an earlier change are settled unsent: they
 *   give a time that no longer holds.
 * - A moved start resets the reminders, so they come 24 hours and 1 hour
 *   before the new start (FR-AD-5).
 * - If asked, and the event is still going to happen, a notice is written
 *   for every attendee who has confirmed their address; the reminders job
 *   sends them.
 *
 * @returns how many attendees will be emailed
 */
export async function recordTimeChange(
  tx: Prisma.TransactionClient,
  change: TimeChange,
): Promise<number> {
  await tx.$executeRaw`
    UPDATE time_change_notices SET settled_at = ${change.now}
    WHERE settled_at IS NULL AND attendee_id IN (
      SELECT id FROM attendees WHERE event_id = ${change.eventId}::uuid)`;
  if (change.startMoved) {
    await tx.$executeRaw`
      DELETE FROM reminder_deliveries WHERE attendee_id IN (
        SELECT id FROM attendees WHERE event_id = ${change.eventId}::uuid)`;
  }
  if (!change.notify || !isRemindable(change.status)) {
    return 0;
  }
  return tx.$executeRaw`
    INSERT INTO time_change_notices (attendee_id, starts_at, ends_at, created_at)
    SELECT id, ${change.startsAt}, ${change.endsAt}, ${change.now}
    FROM attendees
    WHERE event_id = ${change.eventId}::uuid AND status = 'VERIFIED'`;
}

/**
 * Sends the emails about a change of time (FR-EV-5), with the reminders,
 * every minute.
 *
 * At most once: each notice is settled in the transaction that decides to
 * send it, before anything is sent, under the event's row and the
 * attendee's. A run that repeats, or two workers at once, find it settled
 * and send nothing; a crash between the commit and the send loses that
 * email rather than sending it twice.
 */
@Injectable()
export class TimeChangeNotifier {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly mail: AttendeeMail,
  ) {}

  /** @returns how many emails this run sent */
  async sendDue(): Promise<number> {
    const open = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM time_change_notices
      WHERE settled_at IS NULL
      ORDER BY created_at, id
      LIMIT ${BATCH}`;
    let sent = 0;
    for (const { id } of open) {
      if (await this.settle(id)) {
        sent += 1;
      }
    }
    return sent;
  }

  private async settle(noticeId: string): Promise<boolean> {
    const send = await this.prisma.$transaction(async (tx) => {
      const now = this.clock.now();
      // The event's row, then the attendee's, then the notice's: the order
      // of every path that locks them. A change of time holds the event's
      // row while it settles open notices, so it cannot interleave.
      const [owner] = await tx.$queryRaw<{ event_id: string }[]>`
        SELECT attendee.event_id FROM time_change_notices AS notice
        JOIN attendees AS attendee ON attendee.id = notice.attendee_id
        WHERE notice.id = ${noticeId}::uuid`;
      if (owner === undefined || !(await lockEventById(tx, owner.event_id))) {
        return undefined;
      }
      // A later change of time settles the open notices under this lock,
      // so an open one gives the time that holds.
      const [notice] = await tx.$queryRaw<
        { attendee_id: string; settled_at: Date | null }[]
      >`
        SELECT attendee_id, settled_at
        FROM time_change_notices WHERE id = ${noticeId}::uuid`;
      // Gone with its attendee, or settled already.
      if (notice?.settled_at !== null) {
        return undefined;
      }
      const [locked] = await tx.$queryRaw<{ status: AttendeeStatus }[]>`
        SELECT status FROM attendees
        WHERE id = ${notice.attendee_id}::uuid
        FOR UPDATE`;
      const claimed = await tx.$executeRaw`
        UPDATE time_change_notices SET settled_at = ${now}
        WHERE id = ${noticeId}::uuid AND settled_at IS NULL`;
      if (locked === undefined || claimed === 0) {
        return undefined;
      }
      const attendee = await tx.attendee.findUniqueOrThrow({
        where: { id: notice.attendee_id },
        select: {
          email: true,
          demoInboxKeyHash: true,
          event: {
            select: {
              id: true,
              workspaceId: true,
              slug: true,
              title: true,
              status: true,
              startsAt: true,
              endsAt: true,
              timeZone: true,
              accessPolicy: { select: { mode: true, allowedDomains: true } },
            },
          },
        },
      });
      const { event } = attendee;
      const admission = admitsAttendance({
        attendeeStatus: locked.status,
        eventStatus: event.status,
        policy: event.accessPolicy,
        email: attendee.email,
        invited: await hasLiveInvitation(tx, event.id, attendee.email),
      });
      // Settled either way: about an event that will not happen, or to an
      // attendee who lost access, nothing is sent.
      if (!isRemindable(event.status) || !admission.admitted) {
        return undefined;
      }
      return this.mail.prepare(
        tx,
        {
          attendeeId: notice.attendee_id,
          workspaceId: event.workspaceId,
          demoInboxKeyHash: attendee.demoInboxKeyHash,
        },
        timeChangeEmail(attendee.email, event, this.config.app.origin),
      );
    });
    send?.();
    return send !== undefined;
  }
}
