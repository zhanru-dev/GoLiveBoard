import { randomBytes, randomUUID } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import type { DemoResetRequestedPayload } from "@goliveboard/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import {
  eventFilesPrefix,
  UPLOAD_URL_TTL_SECONDS,
  uploadKeyFor,
} from "../assets/assets.service.js";
import { PasswordHasher } from "../auth/password-hasher.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { PRISMA } from "../database/prisma.js";
import { eventSlug } from "../events/domain/slug.js";
import { randomSlugSuffix } from "../events/slug-suffix.js";
import { writeOutbox } from "../outbox/outbox.js";
import { recordReport } from "../reports/report-store.js";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { ObjectStorage } from "../storage/object-storage.js";
import { DEMO_PEOPLE, DEMO_WORKSPACE } from "./demo-accounts.js";
import { lockDemoWorkspace } from "./demo-workspace.js";
import type { DemoActivity } from "./domain/demo-activity.js";
import {
  DEMO_SEED_VERSION,
  type DemoEvent,
  demoSeed,
} from "./domain/demo-seed.js";

/**
 * A deleted event's files are deleted again once every upload link handed
 * out before the reset has expired, with a margin for clocks that differ.
 */
export const PURGE_DELAY_MS = UPLOAD_URL_TTL_SECONDS * 1000 + 5 * 60 * 1000;

const MINUTE_MS = 60_000;

/** How many prefixes one sweep empties at most; the next sweep goes on. */
const PURGE_BATCH = 200;

/** Generous: the reset deletes and writes a few hundred rows at most. */
const TRANSACTION_TIMEOUT_MS = 30_000;

/** When a reset is due: always, for a newer seed, or for a request. */
type ResetCondition =
  | { readonly kind: "always" }
  | { readonly kind: "seed-changed" }
  | { readonly kind: "not-since"; readonly requestedAt: Date };

/** Whether there is nothing to do for `condition`, read under the lock. */
async function alreadyDone(
  tx: Prisma.TransactionClient,
  condition: ResetCondition,
): Promise<boolean> {
  if (condition.kind === "always") {
    return false;
  }
  const workspace = await tx.workspace.findUnique({
    where: { id: DEMO_WORKSPACE.id },
    select: { demoSeedVersion: true, demoResetAt: true },
  });
  // No demo yet: the first visitor's sign-in seeds it (ensure).
  if (workspace === null) {
    return true;
  }
  if (condition.kind === "seed-changed") {
    return workspace.demoSeedVersion === DEMO_SEED_VERSION;
  }
  return (
    workspace.demoResetAt !== null &&
    workspace.demoResetAt.getTime() >= condition.requestedAt.getTime()
  );
}

/**
 * Creates the shared demo workspace and restores it to its seed (FR-AUTH-5).
 * Only the demo workspace and its three people are ever touched: every
 * statement is scoped by the demo workspace's ID.
 */
@Injectable()
export class DemoSeeder {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly passwords: PasswordHasher,
    private readonly storage: ObjectStorage,
    private readonly signals: RealtimeSignals,
    @InjectPinoLogger(DemoSeeder.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Creates the demo workspace, its people and its events, unless it exists.
   * Called before every demo sign-in, so a new environment needs no manual
   * step; concurrent calls create it once.
   */
  async ensure(): Promise<void> {
    // Nearly always it exists: no hashing, no lock.
    const existing = await this.prisma.workspace.findUnique({
      where: { id: DEMO_WORKSPACE.id },
      select: { id: true },
    });
    if (existing !== null) {
      return;
    }
    // Hashing is slow, so it happens before the lock is taken.
    const passwordHash = await this.unusablePasswordHash();
    await this.prisma.$transaction(
      async (tx) => {
        await lockDemoWorkspace(tx);
        const existing = await tx.workspace.findUnique({
          where: { id: DEMO_WORKSPACE.id },
          select: { id: true },
        });
        if (existing !== null) {
          return;
        }
        await this.restoreAccounts(tx, passwordHash);
        await this.writeEvents(tx);
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
  }

  /**
   * Puts the demo workspace back to its seed: everything visitors created or
   * changed is deleted and the seed events are written again, dated from now.
   * Visitors stay signed in.
   *
   * Once the deletion has committed, every stored file of the deleted events
   * goes too: everything under their storage prefixes, so a slate uploaded
   * while the reset ran is not left behind. An upload link handed out before
   * the reset still works for a few minutes, though, and storage may be
   * down, so the same transaction also records the deleted events' prefixes
   * in `pending_file_purges`: the worker's sweep empties them once every such
   * link has expired, and keeps trying for as long as storage fails
   * (purgeDueFiles).
   *
   * @returns how many events were replaced
   */
  async reset(): Promise<number> {
    return (await this.resetUnless({ kind: "always" })) ?? 0;
  }

  /**
   * Records a visitor's request to start the demo again (POST /demo/reset)
   * for the worker to carry out (resetRequested): in the request it could
   * fail on a slow moment, and the visitor would only see an error.
   *
   * @returns when the request was recorded, by the database's clock, which
   * the reset's own time is compared with
   */
  async requestReset(): Promise<Date> {
    return this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ now: Date }[]>`
        SELECT clock_timestamp() AS now`;
      if (row === undefined) {
        throw new Error("The database gave no time");
      }
      const payload: DemoResetRequestedPayload = {
        requestedAt: row.now.toISOString(),
      };
      await writeOutbox(tx, {
        workspaceId: DEMO_WORKSPACE.id,
        type: "demo.reset_requested",
        payload,
      });
      return row.now;
    });
  }

  /**
   * Starts the demo again for a request made at `requestedAt`, unless a
   * reset finished after it: of several visitors asking at once, the demo
   * starts again once, and what they do once it has is not undone by a job
   * that was waiting behind it.
   *
   * @returns how many events were replaced, or undefined if a reset since
   * the request already did it
   */
  async resetRequested(requestedAt: Date): Promise<number | undefined> {
    return this.resetUnless({ kind: "not-since", requestedAt });
  }

  /** When the demo last finished starting again, by the database's clock. */
  async lastResetAt(): Promise<Date | null> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: DEMO_WORKSPACE.id },
      select: { demoResetAt: true },
    });
    return workspace?.demoResetAt ?? null;
  }

  /**
   * Resets the demo workspace if it was seeded from an older seed than this
   * build's (DEMO_SEED_VERSION), once however many workers ask. A demo not
   * created yet is left to the first sign-in.
   *
   * @returns how many events were replaced, or undefined if it was current
   */
  async resetIfSeedChanged(): Promise<number | undefined> {
    return this.resetUnless({ kind: "seed-changed" });
  }

  private async resetUnless(
    condition: ResetCondition,
  ): Promise<number | undefined> {
    const passwordHash = await this.unusablePasswordHash();
    const deletedEventIds = await this.prisma.$transaction(
      async (tx) => {
        await lockDemoWorkspace(tx);
        // Under the lock: of two asking at once, one resets.
        if (await alreadyDone(tx, condition)) {
          return undefined;
        }
        // Runbooks, policies, checks, incidents and assets go with their
        // events (ON DELETE CASCADE).
        const deleted = await tx.$queryRaw<{ id: string }[]>`
          DELETE FROM events WHERE workspace_id = ${DEMO_WORKSPACE.id}::uuid
          RETURNING id`;
        await tx.teamInvitation.deleteMany({
          where: { workspaceId: DEMO_WORKSPACE.id },
        });
        await tx.auditEntry.deleteMany({
          where: { workspaceId: DEMO_WORKSPACE.id },
        });
        await tx.outboxMessage.deleteMany({
          where: { workspaceId: DEMO_WORKSPACE.id },
        });
        // Stored responses of creates, which would replay deleted events.
        await tx.idempotencyRecord.deleteMany({
          where: { scope: { startsWith: `${DEMO_WORKSPACE.id}:` } },
        });
        await this.restoreAccounts(tx, passwordHash);
        await this.writeEvents(tx);
        const eventIds = deleted.map(({ id }) => id);
        await this.recordFilePurges(eventIds, tx);
        // Everyone connected to the demo's old events is disconnected:
        // those events, and their attendees' sessions, are gone.
        await this.signals.recheck(tx, "workspace", [DEMO_WORKSPACE.id]);
        // Last, so it is when the reset finished: a request made before
        // this is covered by it.
        await tx.$executeRaw`
          UPDATE workspaces SET demo_reset_at = clock_timestamp()
          WHERE id = ${DEMO_WORKSPACE.id}::uuid`;
        return eventIds;
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
    if (deletedEventIds === undefined) {
      return undefined;
    }
    for (const prefix of deletedEventIds.flatMap(filePrefixesOf)) {
      await this.removeAllQuietly(prefix);
    }
    return deletedEventIds.length;
  }

  /**
   * The workspace, its three people and their memberships, as seeded. Nobody
   * else belongs to the demo workspace: invitations are Owner-only and the
   * Owner cannot sign in, but any other membership is removed all the same.
   */
  private async restoreAccounts(
    tx: Prisma.TransactionClient,
    passwordHash: string,
  ): Promise<void> {
    await tx.workspace.upsert({
      where: { id: DEMO_WORKSPACE.id },
      create: {
        id: DEMO_WORKSPACE.id,
        name: DEMO_WORKSPACE.name,
        isDemo: true,
        demoSeedVersion: DEMO_SEED_VERSION,
      },
      update: {
        name: DEMO_WORKSPACE.name,
        isDemo: true,
        demoSeedVersion: DEMO_SEED_VERSION,
      },
    });
    const people = Object.values(DEMO_PEOPLE);
    for (const person of people) {
      await tx.user.upsert({
        where: { id: person.id },
        create: {
          id: person.id,
          email: person.email,
          name: person.name,
          passwordHash,
        },
        update: { email: person.email, name: person.name, disabledAt: null },
      });
      await tx.membership.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: DEMO_WORKSPACE.id,
            userId: person.id,
          },
        },
        create: {
          workspaceId: DEMO_WORKSPACE.id,
          userId: person.id,
          role: person.role,
        },
        update: { role: person.role },
      });
    }
    await tx.membership.deleteMany({
      where: {
        workspaceId: DEMO_WORKSPACE.id,
        userId: { notIn: people.map(({ id }) => id) },
      },
    });
  }

  private async writeEvents(tx: Prisma.TransactionClient): Promise<void> {
    const userId = (key: keyof typeof DEMO_PEOPLE | null) =>
      key === null ? null : DEMO_PEOPLE[key].id;
    const now = this.clock.now();
    for (const event of demoSeed(now)) {
      const { id } = await tx.event.create({
        data: {
          workspaceId: DEMO_WORKSPACE.id,
          slug: eventSlug(event.title, randomSlugSuffix()),
          title: event.title,
          description: event.description,
          status: event.status,
          startsAt: event.startsAt,
          endsAt: event.endsAt,
          timeZone: event.timeZone,
          ownerUserId: userId(event.owner),
          expectedAttendance: event.expectedAttendance,
          // The demo's past events completed (the archived one too).
          completedAt:
            event.status === "COMPLETED" || event.status === "ARCHIVED"
              ? event.endsAt
              : null,
          runbookTasks: {
            create: event.tasks.map((task, index) => ({
              title: task.title,
              isCritical: task.isCritical,
              status: task.completedBy === null ? "TODO" : "DONE",
              position: index + 1,
              ownerUserId: userId(task.owner),
              dueAt: task.dueAt,
              completedAt: task.completedAt,
              completedById: userId(task.completedBy),
            })),
          },
          accessPolicy:
            event.accessPolicy === null
              ? undefined
              : {
                  create: {
                    mode: event.accessPolicy.mode,
                    allowedDomains: [...event.accessPolicy.allowedDomains],
                    privacyNoticeVersion:
                      event.accessPolicy.privacyNoticeVersion,
                  },
                },
        },
        select: { id: true },
      });
      if (event.activity !== null) {
        await this.writeActivity(tx, id, event, event.activity);
      }
      // The demo's past events completed (the archived one too): they
      // have reports, read from the attendance written above.
      if (event.status === "COMPLETED" || event.status === "ARCHIVED") {
        await recordReport(tx, id, now);
      }
    }
  }

  /**
   * What happened at the completed event (demo-activity.ts): attendees and
   * the minutes they watched, chat, questions and their votes, a closed poll,
   * a resolved outage, and its status changes in the audit trail.
   */
  private async writeActivity(
    tx: Prisma.TransactionClient,
    eventId: string,
    event: DemoEvent,
    activity: DemoActivity,
  ): Promise<void> {
    const start = event.startsAt.getTime();
    const at = (minute: number, seconds = 0) =>
      new Date(start + minute * MINUTE_MS + seconds * 1000);
    const nth = (ids: readonly string[], index: number): string => {
      const id = ids[index];
      if (id === undefined) {
        throw new Error(
          `The demo activity names a missing row ${String(index)}`,
        );
      }
      return id;
    };
    const attendeeIds = activity.attendees.map(() => randomUUID());
    const idOf = (index: number) => nth(attendeeIds, index);
    const manager = DEMO_PEOPLE.manager.id;

    await tx.attendee.createMany({
      data: activity.attendees.map((person, index) => {
        // Registered over the three weeks before, confirmed minutes later.
        const registered = at(-((index % 21) + 1) * 24 * 60 - index);
        return {
          id: idOf(index),
          eventId,
          email: person.email,
          name: person.name,
          status: person.verified ? "VERIFIED" : "PENDING",
          consentNoticeVersion:
            event.accessPolicy?.privacyNoticeVersion ?? "2026-10",
          consentedAt: registered,
          verifiedAt: person.verified
            ? new Date(registered.getTime() + 5 * MINUTE_MS)
            : null,
          createdAt: registered,
          updatedAt: registered,
        };
      }),
    });

    // One row per attendee and minute watched: thousands, so they are made
    // in the database rather than sent one by one.
    const watched = activity.attendees.flatMap((person, index) =>
      person.watched.map(([from, to]) => ({
        attendee: idOf(index),
        first: at(from).toISOString(),
        last: at(to - 1).toISOString(),
      })),
    );
    await tx.$executeRaw`
      INSERT INTO attendance_minutes (event_id, attendee_id, minute)
      SELECT ${eventId}::uuid, watched.attendee,
             generate_series(watched.first, watched.last, interval '1 minute')
      FROM unnest(
        ${watched.map(({ attendee }) => attendee)}::uuid[],
        ${watched.map(({ first }) => first)}::timestamptz[],
        ${watched.map(({ last }) => last)}::timestamptz[]
      ) AS watched(attendee, first, last)`;

    await tx.chatMessage.createMany({
      data: activity.chat.map((message, index) => ({
        eventId,
        sequence: BigInt(index + 1),
        authorAttendeeId:
          message.author === "manager" ? null : idOf(message.author),
        authorUserId: message.author === "manager" ? manager : null,
        clientMessageId: randomUUID(),
        body: message.body,
        // Seconds apart, so messages in the same minute keep their order.
        createdAt: at(message.minute, index % 60),
      })),
    });

    const questionIds = activity.questions.map(() => randomUUID());
    await tx.question.createMany({
      data: activity.questions.map((question, index) => ({
        id: nth(questionIds, index),
        eventId,
        authorAttendeeId: idOf(question.author),
        body: question.body,
        status: question.answer === null ? "PUBLISHED" : "ANSWERED",
        firstPublishedAt: at(question.minute, 30),
        voteCount: question.voters.length,
        answer: question.answer?.text ?? null,
        answeredAt:
          question.answer === null ? null : at(question.answer.minute),
        createdAt: at(question.minute),
        updatedAt:
          question.answer === null
            ? at(question.minute, 30)
            : at(question.answer.minute),
      })),
    });
    await tx.questionVote.createMany({
      data: activity.questions.flatMap((question, index) =>
        question.voters.map((voter) => ({
          questionId: nth(questionIds, index),
          attendeeId: idOf(voter),
          createdAt: at(question.minute + 1),
        })),
      ),
    });

    const pollId = randomUUID();
    const { poll } = activity;
    await tx.poll.create({
      data: {
        id: pollId,
        eventId,
        question: poll.question,
        status: "CLOSED",
        openedAt: at(poll.openedMinute),
        closedAt: at(poll.closedMinute),
        createdAt: at(poll.openedMinute - 5),
        updatedAt: at(poll.closedMinute),
      },
    });
    const optionIds = poll.options.map(() => randomUUID());
    await tx.pollOption.createMany({
      data: poll.options.map((option, index) => ({
        id: nth(optionIds, index),
        pollId,
        position: index + 1,
        label: option.label,
        voteCount: option.voters.length,
      })),
    });
    await tx.pollVote.createMany({
      data: poll.options.flatMap((option, index) =>
        option.voters.map((voter) => ({
          pollId,
          attendeeId: idOf(voter),
          optionId: nth(optionIds, index),
          createdAt: at(poll.openedMinute + 1),
        })),
      ),
    });

    await tx.incident.create({
      data: {
        eventId,
        kind: "STREAM_UNREACHABLE",
        openedAt: at(activity.outage.openedMinute),
        resolvedAt: at(activity.outage.resolvedMinute),
      },
    });
    await tx.event.update({
      where: { id: eventId },
      data: {
        chatSequence: BigInt(activity.chat.length),
        questionsSequence: BigInt(activity.questions.length),
      },
    });
    await tx.auditEntry.createMany({
      data: activity.transitions.map((transition) => ({
        workspaceId: DEMO_WORKSPACE.id,
        eventId,
        actorKind: "USER" as const,
        actorUserId: manager,
        action: "event.transitioned",
        targetType: "event",
        targetId: eventId,
        before: { status: transition.from },
        after: { status: transition.to },
        createdAt: at(transition.minute),
      })),
    });
  }

  /**
   * A real Argon2 hash of a random secret that is thrown away: the demo
   * people have no password anyone knows, so a password sign-in to them
   * fails like any wrong password, and visitors use the demo sign-in only.
   */
  private async unusablePasswordHash(): Promise<string> {
    return this.passwords.hash(randomBytes(32).toString("base64url"));
  }

  /**
   * Records the storage prefixes of these events for the sweep, to be
   * emptied once every upload link handed out for them has expired. A
   * prefix already recorded keeps its record.
   */
  async recordFilePurges(
    eventIds: readonly string[],
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const notBefore = new Date(this.clock.now().getTime() + PURGE_DELAY_MS);
    await client.pendingFilePurge.createMany({
      data: eventIds.flatMap((eventId) =>
        filePrefixesOf(eventId).map((prefix) => ({ prefix, notBefore })),
      ),
      skipDuplicates: true,
    });
  }

  /**
   * Empties every recorded prefix whose upload links have all expired, and
   * forgets it. When storage fails, the sweep stops and logs the failure;
   * what is left stays recorded, and the next sweep tries again, however
   * long storage stays down.
   *
   * @returns how many prefixes were emptied, and whether any are left due
   */
  async purgeDueFiles(): Promise<{ purged: number; failed: boolean }> {
    const due = await this.prisma.pendingFilePurge.findMany({
      where: { notBefore: { lte: this.clock.now() } },
      orderBy: { notBefore: "asc" },
      take: PURGE_BATCH,
      select: { prefix: true },
    });
    let purged = 0;
    for (const { prefix } of due) {
      try {
        await this.removeAll(prefix);
      } catch (error) {
        this.logger.error(
          { err: error, prefix },
          "Could not delete stored files; the next sweep tries again",
        );
        return { purged, failed: true };
      }
      await this.prisma.pendingFilePurge.deleteMany({ where: { prefix } });
      purged += 1;
    }
    return { purged, failed: false };
  }

  private async removeAll(prefix: string): Promise<void> {
    for (const key of await this.storage.listKeys(prefix)) {
      await this.storage.remove(key);
    }
  }

  /**
   * At once, best effort: the recorded purge runs later and retries, while
   * failing the reset here would leave the demo as visitors left it.
   */
  private async removeAllQuietly(prefix: string): Promise<void> {
    try {
      await this.removeAll(prefix);
    } catch (error) {
      this.logger.warn(
        { err: error, prefix },
        "Could not delete the demo's files",
      );
    }
  }
}

/** Where an event's files are: its slates, and whatever was uploaded for them. */
function filePrefixesOf(eventId: string): string[] {
  const prefix = eventFilesPrefix(eventId);
  return [prefix, uploadKeyFor(prefix)];
}
