import { Writable } from "node:stream";

import type { INestApplicationContext, Type } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import { AppModule } from "../app.module.js";
import { APP_OPTIONS, configureApp } from "../app.setup.js";
import { PasswordHasher } from "../auth/password-hasher.js";
import {
  HEALTH_INDICATORS,
  type HealthIndicator,
} from "../health/health-indicator.js";
import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { TRIAGE_MODEL, type TriageModel } from "../triage/triage-model.js";
import { Mailer } from "../mail/mailer.js";
import { SnsPeer } from "../mail/sns-peer.js";
import {
  ObjectStorage,
  type StorageTimeouts,
} from "../storage/object-storage.js";
import { WorkerModule } from "../worker/worker.module.js";
import { loadTestConfig } from "./config.js";
import type { SafeHttpOptions } from "../net/safe-http.js";
import type { Clock } from "../shared/clock.js";

export { TEST_ORIGIN } from "./config.js";

export interface TestAppOptions {
  /** Environment variables on top of the test defaults. */
  readonly env?: Readonly<Record<string, string>>;
  /** Extra controllers, for routes that exist only in a test. */
  readonly controllers?: Type[];
  readonly healthIndicators?: readonly HealthIndicator[];
  readonly logs?: LogCapture;
  readonly clock?: Clock;
  /** Replaces SMTP; by default, email goes nowhere. */
  readonly mailer?: Mailer;
  /** Replaces the password hasher, e.g. to pause a sign-in mid-way. */
  readonly passwordHasher?: PasswordHasher;
  /** DNS and address rules for outbound requests (see TestStream). */
  readonly safeHttp?: SafeHttpOptions;
  /** Shorter storage limits, to test what happens when storage hangs. */
  readonly storageTimeouts?: StorageTimeouts;
  /**
   * Providers replaced by a subclass with the same dependencies, e.g. one
   * that pauses at a chosen point to force an interleaving.
   */
  readonly replace?: readonly (readonly [Type, Type])[];
  /** The AI triage model, in place of the one AI_PROVIDER names. */
  readonly triageModel?: TriageModel | null;
  /** SNS and STS, for the SES event stream (FR-AD-7). */
  readonly snsPeer?: SnsPeer;
}

class DiscardingMailer extends Mailer {
  send(): Promise<void> {
    return Promise.resolve();
  }
}

/**
 * Starts the real application in memory, configured exactly like `main.ts`,
 * for tests that send HTTP requests with supertest.
 */
export async function createTestApp(
  options: TestAppOptions = {},
): Promise<NestExpressApplication> {
  const config = loadTestConfig({
    LOG_LEVEL: options.logs === undefined ? "silent" : "info",
    ...options.env,
  });
  const builder = Test.createTestingModule({
    imports: [
      AppModule.forRoot(config, {
        logDestination: options.logs,
        clock: options.clock,
        safeHttp: options.safeHttp,
      }),
    ],
    controllers: options.controllers ?? [],
  });
  builder
    .overrideProvider(Mailer)
    .useValue(options.mailer ?? new DiscardingMailer());
  if (options.passwordHasher !== undefined) {
    builder.overrideProvider(PasswordHasher).useValue(options.passwordHasher);
  }
  if (options.healthIndicators !== undefined) {
    builder
      .overrideProvider(HEALTH_INDICATORS)
      .useValue(options.healthIndicators);
  }
  for (const [original, replacement] of options.replace ?? []) {
    builder.overrideProvider(original).useClass(replacement);
  }
  if (options.triageModel !== undefined) {
    builder.overrideProvider(TRIAGE_MODEL).useValue(options.triageModel);
  }
  if (options.snsPeer !== undefined) {
    builder.overrideProvider(SnsPeer).useValue(options.snsPeer);
  }
  const { storageTimeouts } = options;
  if (storageTimeouts !== undefined) {
    builder.overrideProvider(ObjectStorage).useFactory({
      inject: [APP_CONFIG],
      factory: (appConfig: AppConfig) =>
        new ObjectStorage(appConfig, storageTimeouts),
    });
  }
  const moduleRef = await builder.compile();
  const app =
    moduleRef.createNestApplication<NestExpressApplication>(APP_OPTIONS);
  configureApp(app);
  await app.init();
  return app;
}

const LogEntry = z.looseObject({
  level: z.number(),
  msg: z.string().optional(),
  req: z
    .looseObject({ id: z.string().optional(), path: z.string().optional() })
    .optional(),
  res: z.looseObject({ statusCode: z.number() }).optional(),
  err: z.looseObject({ message: z.string(), stack: z.string() }).optional(),
});
export type LogEntry = z.infer<typeof LogEntry>;

/** Pino level numbers. */
export const LOG_LEVEL = { info: 30, warn: 40, error: 50 } as const;

/** A log destination that keeps every line, so tests can assert on logs. */
export class LogCapture extends Writable {
  readonly lines: string[] = [];

  override _write(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    this.lines.push(chunk.toString("utf8"));
    callback();
  }

  entries(): LogEntry[] {
    return this.lines.map((line) => LogEntry.parse(JSON.parse(line)));
  }

  forRequest(requestId: string): LogEntry[] {
    return this.entries().filter((entry) => entry.req?.id === requestId);
  }
}

export interface TestWorkerOptions {
  readonly env?: Readonly<Record<string, string>>;
  readonly clock?: Clock;
  readonly safeHttp?: SafeHttpOptions;
  /** Run the relay loop and queue consumers; off by default. */
  readonly consume?: boolean;
  /** Receives the mail the worker sends; discarded by default. */
  readonly mailer?: Mailer;
  /** The AI triage model, in place of the one AI_PROVIDER names. */
  readonly triageModel?: TriageModel | null;
}

/**
 * Starts the worker's modules in memory. With `consume` off (the default)
 * nothing runs in the background: tests call relayOnce, process and
 * scheduleDueChecks themselves and get deterministic results.
 */
export async function createTestWorker(
  options: TestWorkerOptions = {},
): Promise<INestApplicationContext> {
  const config = loadTestConfig({ LOG_LEVEL: "silent", ...options.env });
  const builder = Test.createTestingModule({
    imports: [
      WorkerModule.forRoot(config, {
        clock: options.clock,
        safeHttp: options.safeHttp,
        worker: { consume: options.consume ?? false },
      }),
    ],
  })
    .overrideProvider(Mailer)
    .useValue(options.mailer ?? new DiscardingMailer());
  if (options.triageModel !== undefined) {
    builder.overrideProvider(TRIAGE_MODEL).useValue(options.triageModel);
  }
  const moduleRef = await builder.compile();
  await moduleRef.init();
  return moduleRef;
}
