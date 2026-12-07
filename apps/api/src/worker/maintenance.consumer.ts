import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { DemoEventsDeletedPayload, DemoResetJob } from "@goliveboard/contracts";
import { type Job, type Queue, Worker } from "bullmq";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { QUEUES } from "../queues/queues.module.js";
import {
  closeWithin,
  consumerConnection,
  MAINTENANCE_JOBS,
  MAINTENANCE_QUEUE,
  type QueueName,
  queueTelemetry,
} from "../queues/queues.js";
import {
  WORKER_OPTIONS,
  type WorkerOptions,
} from "../worker/worker-options.js";
import { ReminderSender } from "../attendees/reminder-sender.js";
import { TimeChangeNotifier } from "../attendees/time-change-notices.js";
import { RetentionJob } from "../attendees/retention-job.js";
import { purgeInviteRequests } from "../admin/invite-requests.queries.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DemoSeeder } from "../demo/demo-seeder.js";
import { DEMO_SEED_VERSION } from "../demo/domain/demo-seed.js";

export const DEMO_RESET_SCHEDULER_ID = "demo-reset";
export const FILE_PURGE_SCHEDULER_ID = "file-purge";

export const REMINDERS_SCHEDULER_ID = "reminders";
export const RETENTION_SCHEDULER_ID = "retention";

/** How often recorded file purges are swept. */
export const FILE_PURGE_EVERY_MS = 5 * 60 * 1000;

/** How often due reminders are looked for (FR-AD-5). */
export const REMINDERS_EVERY_MS = 60 * 1000;

/** The daily retention job (FR-AD-6), after the demo reset. */
export const RETENTION_SCHEDULE = {
  pattern: "0 4 * * *",
  tz: "Europe/London",
} as const;

/**
 * Every night at 03:00 UK time (docs/06, section 10). The time zone makes
 * BullMQ follow British Summer Time, so it is 03:00 on the clock all year.
 */
export const DEMO_RESET_SCHEDULE = {
  pattern: "0 3 * * *",
  tz: "Europe/London",
} as const;

/**
 * Keeps the nightly demo reset scheduled while demo mode is on, and runs it.
 * BullMQ's job scheduler fires once per night however many workers run; with
 * demo mode off the schedule is removed, so a later deployment without demo
 * mode never resets anything. In every deployment it also keeps scheduled
 * the sweep of recorded file purges (every 5 minutes), reminders (every
 * minute) and the daily retention job.
 */
@Injectable()
export class MaintenanceConsumer
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private worker: Worker | undefined;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(QUEUES) private readonly queues: ReadonlyMap<QueueName, Queue>,
    @Inject(WORKER_OPTIONS) private readonly options: WorkerOptions,
    private readonly seeder: DemoSeeder,
    private readonly reminders: ReminderSender,
    private readonly timeChanges: TimeChangeNotifier,
    private readonly retention: RetentionJob,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    @InjectPinoLogger(MaintenanceConsumer.name)
    private readonly logger: PinoLogger,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.options.consume) {
      return;
    }
    const queue = this.queues.get(MAINTENANCE_QUEUE);
    // Also with demo mode off: purges recorded before it was switched off
    // still have files to delete.
    await queue?.upsertJobScheduler(
      FILE_PURGE_SCHEDULER_ID,
      { every: FILE_PURGE_EVERY_MS },
      { name: MAINTENANCE_JOBS.filePurge },
    );
    await queue?.upsertJobScheduler(
      REMINDERS_SCHEDULER_ID,
      { every: REMINDERS_EVERY_MS },
      { name: MAINTENANCE_JOBS.reminders },
    );
    await queue?.upsertJobScheduler(
      RETENTION_SCHEDULER_ID,
      RETENTION_SCHEDULE,
      {
        name: MAINTENANCE_JOBS.retention,
      },
    );
    if (this.config.demo.enabled) {
      await queue?.upsertJobScheduler(
        DEMO_RESET_SCHEDULER_ID,
        DEMO_RESET_SCHEDULE,
        { name: MAINTENANCE_JOBS.demoReset },
      );
      // One job per seed version, however many workers start: a new seed
      // shows as soon as the deploy is out, not after the next 03:00.
      await queue?.add(
        MAINTENANCE_JOBS.demoSeedRefresh,
        {},
        {
          jobId: `${MAINTENANCE_JOBS.demoSeedRefresh}-${String(DEMO_SEED_VERSION)}`,
          removeOnComplete: true,
          removeOnFail: 100,
        },
      );
    } else {
      await queue?.removeJobScheduler(DEMO_RESET_SCHEDULER_ID);
    }
    this.worker = new Worker(MAINTENANCE_QUEUE, (job) => this.process(job), {
      connection: consumerConnection(this.config),
      prefix: this.config.queues.prefix,
      telemetry: queueTelemetry(),
      concurrency: 1,
    });
    this.worker.on("failed", (job, error) => {
      this.logger.error(
        { err: error, jobId: job?.id, jobName: job?.name },
        "Maintenance job failed",
      );
    });
  }

  async onApplicationShutdown(): Promise<void> {
    const worker = this.worker;
    if (worker === undefined) {
      return;
    }
    const clean = await closeWithin(
      () => worker.close(),
      async () => {
        void worker.close(true);
        await worker.disconnect();
      },
    );
    if (!clean) {
      this.logger.warn(
        "Maintenance worker did not close in time; disconnected",
      );
    }
  }

  /** Exposed for tests, which run jobs without a BullMQ worker. */
  async process(
    job: Pick<Job, "name"> & Partial<Pick<Job, "data">>,
  ): Promise<void> {
    switch (job.name) {
      case MAINTENANCE_JOBS.demoReset: {
        // A reset queued before demo mode was switched off must not run.
        if (!this.config.demo.enabled) {
          return;
        }
        const { requestedAt } = DemoResetJob.parse(job.data ?? {});
        // The nightly schedule's job carries nothing: it always resets.
        if (requestedAt === undefined) {
          const removedEvents = await this.seeder.reset();
          this.logger.info({ removedEvents }, "Demo workspace reset");
          return;
        }
        const removedEvents = await this.seeder.resetRequested(
          new Date(requestedAt),
        );
        this.logger.info(
          { removedEvents, requestedAt },
          removedEvents === undefined
            ? "Demo reset request already met by a later reset"
            : "Demo workspace reset on request",
        );
        return;
      }
      case MAINTENANCE_JOBS.demoSeedRefresh: {
        if (!this.config.demo.enabled) {
          return;
        }
        const removedEvents = await this.seeder.resetIfSeedChanged();
        if (removedEvents !== undefined) {
          this.logger.info(
            { removedEvents, seedVersion: DEMO_SEED_VERSION },
            "Demo workspace reset for a new seed",
          );
        }
        return;
      }
      case MAINTENANCE_JOBS.filePurge: {
        const { purged, failed } = await this.seeder.purgeDueFiles();
        if (purged > 0 || failed) {
          this.logger.info({ purged, failed }, "Swept recorded file purges");
        }
        return;
      }
      case MAINTENANCE_JOBS.reminders: {
        const sent = await this.reminders.sendDue();
        if (sent > 0) {
          this.logger.info({ sent }, "Reminders sent");
        }
        const told = await this.timeChanges.sendDue();
        if (told > 0) {
          this.logger.info(
            { sent: told },
            "Emails about a change of time sent",
          );
        }
        return;
      }
      case MAINTENANCE_JOBS.retention: {
        const outcome = await this.retention.run();
        const inviteRequests = await purgeInviteRequests(
          this.prisma,
          this.clock.now(),
        );
        this.logger.info(
          { ...outcome, inviteRequests },
          "Retention job finished",
        );
        return;
      }
      case MAINTENANCE_JOBS.legacyDemoPurgeFiles: {
        // Queued by an earlier build, which purged here and gave up after
        // its last retry. Recorded instead, the sweep keeps trying.
        const { eventIds } = DemoEventsDeletedPayload.parse(job.data);
        await this.seeder.recordFilePurges(eventIds);
        return;
      }
      default:
        throw new Error(`Unknown maintenance job "${job.name}"`);
    }
  }
}
