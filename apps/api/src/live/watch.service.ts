import { Inject, Injectable } from "@nestjs/common";
import {
  type RealtimeFailure,
  type WatchInfo,
  WatchHeartbeat,
} from "@goliveboard/contracts";

import { AssetsService } from "../assets/assets.service.js";
import { publicStatusOf } from "../attendees/domain/admission.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { isOnBackup, watchedStreamUrl } from "./domain/backup.js";
import { watchedStreamKey } from "./stream-key.js";
import { isOnHold } from "./domain/hold.js";
import { Participants } from "./participants.js";
import type { Sender } from "./chat.service.js";

const failure = (error: RealtimeFailure["error"]): RealtimeFailure => ({
  ok: false,
  error,
});

/** The watch page (FR-RN-1) and the attendance it records (FR-RN-7). */
@Injectable()
export class WatchService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly participants: Participants,
    private readonly assets: AssetsService,
  ) {}

  /** For an attendee the event admits (AttendeeGuard decided). */
  async info(eventId: string): Promise<WatchInfo> {
    const event = await this.prisma.event.findUniqueOrThrow({
      where: { id: eventId },
      select: {
        slug: true,
        title: true,
        status: true,
        streamUrl: true,
        backupStreamUrl: true,
        onHoldSince: true,
        onBackupSince: true,
      },
    });
    const onHold = isOnHold(event);
    // The latest move to LIVE: a recording plays as if live from then.
    const wentLive =
      event.status === "LIVE"
        ? await this.prisma.auditEntry.findFirst({
            where: {
              eventId,
              action: "event.transitioned",
              after: { path: ["status"], equals: "LIVE" },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: { createdAt: true },
          })
        : null;
    return {
      slug: event.slug,
      title: event.title,
      status: publicStatusOf(event.status),
      onHold,
      onBackup: isOnBackup(event),
      // On hold, the page has no stream to play: the slate is all it shows.
      // On the backup (FR-ST-5), it plays the backup.
      streamUrl: watchedStreamUrl(event),
      streamKey: watchedStreamKey(event),
      liveSince: wentLive?.createdAt.toISOString() ?? null,
      slate: await this.assets.slateLinkFor(eventId),
    };
  }

  /**
   * Records that an attendee watched during this minute. Several heartbeats
   * in one minute, from any number of tabs, make one row.
   */
  async heartbeat(
    sender: Sender,
    payload: unknown,
  ): Promise<{ ok: true } | RealtimeFailure> {
    const parsed = WatchHeartbeat.safeParse(payload);
    if (!parsed.success) {
      return failure("INVALID");
    }
    const first = await this.participants.authorize(
      sender.identity,
      { slug: parsed.data.slug },
      sender.connectionId,
    );
    if (!first.ok) {
      return failure(first.error);
    }
    const { eventId } = first.participant;
    return this.prisma.$transaction(async (tx) => {
      // A share lock: heartbeats do not wait for one another, but every
      // change to who may take part (which locks the row for update) waits
      // for them, and they for it. Decided again under it.
      await tx.$queryRaw`SELECT id FROM events WHERE id = ${eventId}::uuid FOR SHARE`;
      const access = await this.participants.authorize(
        sender.identity,
        { id: eventId },
        sender.connectionId,
        tx,
      );
      if (!access.ok) {
        return failure(access.error);
      }
      const { participant } = access;
      if (participant.attendeeId === undefined) {
        // Staff watch to run the event; the audience is attendees.
        return { ok: true as const };
      }
      if (participant.status !== "LIVE") {
        return failure("CLOSED");
      }
      const now = this.clock.now();
      const minute = new Date(now.getTime() - (now.getTime() % 60_000));
      await tx.$executeRaw`
        INSERT INTO attendance_minutes (event_id, attendee_id, minute)
        VALUES (${eventId}::uuid, ${participant.attendeeId}::uuid, ${minute})
        ON CONFLICT DO NOTHING`;
      return { ok: true as const };
    });
  }
}
