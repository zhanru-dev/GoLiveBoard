import { randomBytes } from "node:crypto";

import type { INestApplicationContext } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  CheckStreamJob,
  Incident,
  LiveOps,
  Readiness,
  StreamAfterEnd,
  StreamCheckPage,
} from "@goliveboard/contracts";
import { type Queue } from "bullmq";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { inject } from "vitest";
import { z } from "zod";

import { QUEUES } from "../queues/queues.module.js";
import type { QueueName } from "../queues/queues.js";
import { ApiClient, type TestSession } from "../testing/api-client.js";
import {
  blockWrites,
  createTestDatabase,
  type TestDatabase,
} from "../testing/database.js";
import { createEvent, prepareForLaunch } from "../testing/events.js";
import { TestClock } from "../testing/fakes.js";
import { createTestApp, createTestWorker } from "../testing/test-app.js";
import { TestStream } from "../testing/test-stream.js";
import { StreamCheckScheduler } from "./stream-check-scheduler.js";
import { StreamChecksConsumer } from "./stream-checks.consumer.js";
import { StreamMonitor } from "./stream-monitor.js";
import { captureSpans } from "../testing/spans.js";
import { captureMetrics } from "../testing/metrics.js";
import { METRICS } from "../observability/metrics.js";

const Incidents = z.array(Incident);
const SECOND = 1_000;
const SKIPPED = { recorded: false, incident: "NONE" };

describe("stream checks and incidents (FR-ST-2)", () => {
  let database: TestDatabase;
  let stream: TestStream;
  let app: NestExpressApplication;
  let worker: INestApplicationContext;
  let api: ApiClient;
  let owner: TestSession;
  const clock = new TestClock(new Date("2026-12-01T17:30:00.000Z"));
  let slots = 0;

  beforeAll(async () => {
    database = await createTestDatabase();
    stream = await TestStream.start();
    // Only the worker gets the real Valkey: the API's rate limits would
    // count this file's sign-ups together with other files' by address.
    const env = { DATABASE_URL: database.url };
    const workerEnv = {
      ...env,
      VALKEY_URL: inject("valkeyUrl"),
      QUEUE_PREFIX: `test-${randomBytes(4).toString("hex")}`,
    };
    app = await createTestApp({ env, clock, safeHttp: stream.clientOptions() });
    worker = await createTestWorker({
      env: workerEnv,
      clock,
      safeHttp: stream.clientOptions(),
    });
    api = new ApiClient(app);
    owner = await api.newOwner();
  });

  afterAll(async () => {
    await worker.close();
    await app.close();
    await stream.stop();
    await database.drop();
  });

  /** An event starting at 18:00 whose stream is the test stream. */
  async function monitoredEvent(path?: string) {
    const event = await createEvent(api, owner);
    const response = await api.send(
      owner,
      "put",
      `/events/${event.id}/stream`,
      {
        url: stream.url(path),
      },
    );
    expect(response.status, response.text).toBe(200);
    return event;
  }

  /** Runs one check in a new slot, 30 seconds after the previous one. */
  function checkNow(eventId: string) {
    clock.advance(30 * SECOND);
    slots += 1;
    return worker
      .get(StreamMonitor)
      .check(eventId, new Date(Date.UTC(2026, 11, 1, 0, 0, slots)));
  }

  const incidents = async (eventId: string) =>
    Incidents.parse(
      (await api.get(owner, `/events/${eventId}/incidents`)).body,
    );

  const checks = async (eventId: string) =>
    StreamCheckPage.parse(
      (await api.get(owner, `/events/${eventId}/stream/checks`)).body,
    ).items;

  const storedChecks = async (eventId: string) =>
    (
      await database.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM stream_checks WHERE event_id = $1",
        [eventId],
      )
    )[0]?.count;

  const streamCriterion = async (eventId: string) =>
    Readiness.parse(
      (await api.get(owner, `/events/${eventId}/readiness`)).body,
    ).criteria.find((criterion) => criterion.criterion === "STREAM_REACHABLE");

  it("traces and counts each check with its event and whether the stream played", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "NOT_FOUND";
    const captured = captureSpans();
    const counted = captureMetrics();
    try {
      await checkNow(event.id);

      const span = captured.spans().find(({ name }) => name === "stream.check");
      expect(span?.attributes).toMatchObject({
        "goliveboard.event_id": event.id,
        "goliveboard.stream.healthy": false,
      });
      expect(span?.attributes["goliveboard.stream.latency_ms"]).toBeTypeOf(
        "number",
      );
      expect(await counted.points(METRICS.streamChecks)).toMatchObject([
        {
          attributes: {
            "goliveboard.event_id": event.id,
            "goliveboard.stream.healthy": false,
          },
          value: 1,
        },
      ]);
    } finally {
      await captured.stop();
      await counted.stop();
    }
  });

  it("opens an incident after two failures in a row and resolves it after two successes", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "OK";
    expect(await checkNow(event.id)).toEqual({
      recorded: true,
      incident: "NONE",
    });
    expect(await streamCriterion(event.id)).toMatchObject({ blocking: false });

    stream.behaviour = "NOT_FOUND";
    expect((await checkNow(event.id)).incident).toBe("NONE");
    expect(await incidents(event.id)).toEqual([]);
    expect((await checkNow(event.id)).incident).toBe("OPEN");
    const [opened] = await incidents(event.id);
    expect(opened).toMatchObject({
      kind: "STREAM_UNREACHABLE",
      openedAt: clock.now().toISOString(),
      resolvedAt: null,
    });
    expect(await streamCriterion(event.id)).toMatchObject({
      blocking: true,
      evidence:
        "The last stream check failed less than a minute ago (HTTP 404).",
    });

    expect((await checkNow(event.id)).incident).toBe("NONE");
    expect(await incidents(event.id)).toHaveLength(1);

    stream.behaviour = "OK";
    expect((await checkNow(event.id)).incident).toBe("NONE");
    expect((await incidents(event.id))[0]?.resolvedAt).toBeNull();
    expect((await checkNow(event.id)).incident).toBe("RESOLVE");
    expect(await incidents(event.id)).toEqual([
      { ...opened, resolvedAt: clock.now().toISOString() },
    ]);
    expect((await checks(event.id)).map((check) => check.ok)).toEqual([
      true,
      true,
      false,
      false,
      false,
      true,
    ]);
  });

  it("records one check per slot, however often the job runs", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "OK";
    const slot = new Date("2026-12-01T17:00:00.000Z");
    const monitor = worker.get(StreamMonitor);
    const block = await blockWrites(database.url, "stream_checks");

    // All three fetch, then hold at the event lock or the insert, so they
    // really overlap when released.
    const running = [1, 2, 3].map(() => monitor.check(event.id, slot));
    await block.waitForWaiters(running.length);
    await block.release();
    const outcomes = await Promise.all(running);

    expect(outcomes.filter((outcome) => outcome.recorded)).toHaveLength(1);
    expect(await checks(event.id)).toHaveLength(1);
  });

  it("opens one incident when failing checks finish together", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "NOT_FOUND";
    // One failure is already recorded, so each next failure is the second
    // in a row and wants to open the incident.
    expect((await checkNow(event.id)).incident).toBe("NONE");
    const monitor = worker.get(StreamMonitor);
    const block = await blockWrites(database.url, "incidents");

    // The first check opens the incident and holds at that write; the second
    // must wait for the event lock, not judge in parallel. Without the lock
    // both would see two failures and no open incident, and both would try
    // to open one.
    const running = [1, 2].map((second) =>
      monitor.check(event.id, new Date(Date.UTC(2026, 11, 1, 1, 0, second))),
    );
    await block.waitForWaiters(running.length);
    await block.release();
    const outcomes = await Promise.all(running);

    expect(outcomes.map((outcome) => outcome.incident).sort()).toEqual([
      "NONE",
      "OPEN",
    ]);
    expect(await incidents(event.id)).toHaveLength(1);
    expect(await storedChecks(event.id)).toBe(3);
  });

  it.each([
    ["HANG", "Timed out after 0.5 seconds"],
    ["NOT_HLS", "The response is not an HLS playlist"],
  ] as const)("explains a %s failure", async (behaviour, failure) => {
    const event = await monitoredEvent();
    stream.behaviour = behaviour;

    await checkNow(event.id);

    expect((await checks(event.id))[0]).toMatchObject({ ok: false, failure });
    stream.behaviour = "OK";
  });

  it("does not count checks of an old URL for a new one", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "OK";
    await checkNow(event.id);

    await api.send(owner, "put", `/events/${event.id}/stream`, {
      url: stream.url(`/redirect?to=${encodeURIComponent(stream.url())}`),
    });

    expect(await streamCriterion(event.id)).toMatchObject({
      blocking: true,
      evidence: "The stream has not been checked yet.",
    });
  });

  it("cannot slip a failed check in between a go-live's readiness check and its commit", async () => {
    const event = await createEvent(api, owner);
    await api.send(owner, "post", `/events/${event.id}/transitions`, {
      to: "CONFIGURING",
    });
    await prepareForLaunch(api, database, owner, event.id, clock.now());
    await api.send(owner, "put", `/events/${event.id}/stream`, {
      url: stream.url(),
    });
    stream.behaviour = "OK";
    await checkNow(event.id);
    const ready = await api.send(
      owner,
      "post",
      `/events/${event.id}/transitions`,
      {
        to: "READY",
      },
    );
    expect(ready.status, ready.text).toBe(200);
    const block = await blockWrites(database.url, "events");

    // Go-live locks the event, finds no blocker, and waits to write…
    const goLive = Promise.resolve(
      api.send(owner, "post", `/events/${event.id}/transitions`, {
        to: "LIVE",
      }),
    );
    await block.waitForWaiters(1);
    // …so a failing check must wait for that lock rather than commit first.
    stream.behaviour = "NOT_FOUND";
    const failing = checkNow(event.id);
    await block.waitForWaiters(2);
    await block.release();

    expect((await goLive).status).toBe(200);
    expect((await failing).recorded).toBe(true);
    const [order] = await database.query<{ checked_after_live: boolean }>(
      `SELECT (
         SELECT id FROM stream_checks WHERE event_id = $1::uuid ORDER BY id DESC LIMIT 1
       ) > (
         SELECT id FROM outbox_messages
         WHERE payload->>'eventId' = $1::text AND payload->>'to' = 'LIVE'
       ) AS checked_after_live`,
      [event.id],
    );
    // UUID v7 IDs are ordered by creation: the check was written after LIVE.
    expect(order?.checked_after_live).toBe(true);
    stream.behaviour = "OK";
  });

  it("drops a result for a URL that was replaced while it was being fetched", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "HANG";

    const pending = checkNow(event.id);
    await api.send(owner, "put", `/events/${event.id}/stream`, {
      url: stream.url(`/redirect?to=${encodeURIComponent(stream.url())}`),
    });

    expect(await pending).toEqual({ recorded: false, incident: "NONE" });
    expect(await checks(event.id)).toEqual([]);
    stream.behaviour = "OK";
  });

  const transition = async (eventId: string, to: string) => {
    const response = await api.send(
      owner,
      "post",
      `/events/${eventId}/transitions`,
      { to },
    );
    expect(response.status, response.text).toBe(200);
  };

  it("records nothing for an archived event (FR-EV-4)", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "OK";
    await transition(event.id, "CANCELLED");
    await transition(event.id, "ARCHIVED");
    const requestsBefore = stream.requests;

    expect(await checkNow(event.id)).toEqual(SKIPPED);
    expect(await storedChecks(event.id)).toBe(0);
    // It does not even fetch the stream.
    expect(stream.requests).toBe(requestsBefore);
  });

  it("drops a check that was running while the event was archived", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "OK";
    await transition(event.id, "CANCELLED");
    const block = await blockWrites(database.url, "events");

    // Archiving locks the event and waits to write…
    const archive = Promise.resolve(
      api.send(owner, "post", `/events/${event.id}/transitions`, {
        to: "ARCHIVED",
      }),
    );
    await block.waitForWaiters(1);
    // …while a check, which read the event before that, fetches the stream
    // and then waits for the same lock.
    const check = checkNow(event.id);
    await block.waitForWaiters(2);
    await block.release();

    expect((await archive).status).toBe(200);
    expect(await check).toEqual(SKIPPED);
    expect(await storedChecks(event.id)).toBe(0);
  });

  it("skips an event without a stream URL", async () => {
    const event = await createEvent(api, owner);

    expect(await checkNow(event.id)).toEqual({
      recorded: false,
      incident: "NONE",
    });
  });

  describe("a backup stream (FR-ST-5)", () => {
    afterEach(() => {
      stream.behaviour = "OK";
      stream.backupBehaviour = "OK";
    });

    async function eventWithBackup() {
      const event = await createEvent(api, owner);
      const response = await api.send(
        owner,
        "put",
        `/events/${event.id}/stream`,
        {
          url: stream.url(),
          backupUrl: stream.url(undefined, "backup.stream.test"),
        },
      );
      expect(response.status, response.text).toBe(200);
      return event;
    }

    it("is checked in the same slot as the main stream, each on its own", async () => {
      const event = await eventWithBackup();
      stream.backupBehaviour = "NOT_FOUND";

      await checkNow(event.id);

      const items = await checks(event.id);
      expect(
        items
          .map(({ role, ok, url }) => ({ role, ok, url }))
          .sort((a, b) => a.role.localeCompare(b.role)),
      ).toEqual([
        {
          role: "BACKUP",
          ok: false,
          url: stream.url(undefined, "backup.stream.test"),
        },
        { role: "MAIN", ok: true, url: stream.url() },
      ]);
    });

    it("opens no incident when only the backup fails, and one when the main stream does", async () => {
      const event = await eventWithBackup();
      stream.backupBehaviour = "NOT_FOUND";
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect(await incidents(event.id)).toEqual([]);
      // Readiness is about the main stream.
      expect(await streamCriterion(event.id)).toMatchObject({
        blocking: false,
      });

      stream.behaviour = "NOT_FOUND";
      stream.backupBehaviour = "OK";
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect((await checkNow(event.id)).incident).toBe("OPEN");
    });

    it("stops checking a backup taken away", async () => {
      const event = await eventWithBackup();
      const response = await api.send(
        owner,
        "put",
        `/events/${event.id}/stream`,
        { url: stream.url(), backupUrl: null },
      );
      expect(response.status, response.text).toBe(200);

      await checkNow(event.id);

      expect((await checks(event.id)).map(({ role }) => role)).toEqual([
        "MAIN",
      ]);
    });

    it("shows the backup's latest check in the operations room, and none once it is taken away", async () => {
      const event = await eventWithBackup();
      stream.backupBehaviour = "NOT_FOUND";
      await checkNow(event.id);
      const room = async () =>
        LiveOps.parse(
          (await api.get(owner, `/events/${event.id}/live-ops`)).body,
        );

      expect((await room()).backupStream).toMatchObject({
        ok: false,
        checkedAt: clock.now().toISOString(),
      });
      expect((await room()).stream).toMatchObject({ ok: true });

      await api.send(owner, "put", `/events/${event.id}/stream`, {
        url: stream.url(),
        backupUrl: null,
      });
      expect((await room()).backupStream).toBeNull();
    });

    describe("moving attendees to it when the main stream goes down", () => {
      // Each check moves the clock on: a fresh session each time, so the
      // access token never expires part way.
      beforeEach(async () => {
        owner = await api.newOwner();
      });

      /** Live, set directly: going live is not what these tests are about. */
      async function liveWithBackup() {
        const event = await eventWithBackup();
        await database.query(
          "UPDATE events SET status = 'LIVE' WHERE id = $1",
          [event.id],
        );
        return event;
      }

      const onBackupSince = async (eventId: string) =>
        (
          await database.query<{ on_backup_since: Date | null }>(
            "SELECT on_backup_since FROM events WHERE id = $1",
            [eventId],
          )
        )[0]?.on_backup_since ?? null;

      const moves = (eventId: string) =>
        database.query<{ action: string; actor_kind: string; after: unknown }>(
          `SELECT action, actor_kind, after FROM audit_entries
           WHERE event_id = $1 AND action LIKE 'event.backup_%' ORDER BY id`,
          [eventId],
        );

      it("moves them at the main stream's first failed check, before its incident, and never back by itself", async () => {
        const event = await liveWithBackup();
        // Both streams play: no one moves, however many checks pass.
        await checkNow(event.id);
        await checkNow(event.id);
        expect(await onBackupSince(event.id)).toBeNull();
        stream.behaviour = "NOT_FOUND";

        expect((await checkNow(event.id)).incident).toBe("NONE");

        expect(await onBackupSince(event.id)).toEqual(clock.now());
        expect(await moves(event.id)).toEqual([
          {
            action: "event.backup_started",
            actor_kind: "SYSTEM",
            after: { onBackup: true, automatic: true },
          },
        ]);
        const room = LiveOps.parse(
          (await api.get(owner, `/events/${event.id}/live-ops`)).body,
        );
        expect(room.event.onBackup).toBe(true);
        expect(room.timeline.at(-1)).toMatchObject({
          kind: "BACKUP_STARTED",
          automatic: true,
        });

        // The incident, which pages people, still waits for a second
        // failed check; attendees are moved once.
        expect((await checkNow(event.id)).incident).toBe("OPEN");
        expect(await moves(event.id)).toHaveLength(1);

        // The main stream comes back: moving back is the team's call.
        stream.behaviour = "OK";
        await checkNow(event.id);
        expect((await checkNow(event.id)).incident).toBe("RESOLVE");
        expect(await onBackupSince(event.id)).not.toBeNull();
        expect(await moves(event.id)).toHaveLength(1);
      });

      it("moves no one on a failed check of the backup", async () => {
        const event = await liveWithBackup();
        stream.backupBehaviour = "NOT_FOUND";

        await checkNow(event.id);
        await checkNow(event.id);

        expect(await onBackupSince(event.id)).toBeNull();
      });

      it("leaves them on the main stream when the backup is down too", async () => {
        const event = await liveWithBackup();
        stream.behaviour = "NOT_FOUND";
        stream.backupBehaviour = "NOT_FOUND";

        expect((await checkNow(event.id)).incident).toBe("NONE");
        expect(await onBackupSince(event.id)).toBeNull();
        expect((await checkNow(event.id)).incident).toBe("OPEN");

        expect(await onBackupSince(event.id)).toBeNull();
        expect(await moves(event.id)).toEqual([]);
      });

      it("moves no one before the event is live", async () => {
        const event = await eventWithBackup();
        await checkNow(event.id);
        stream.behaviour = "NOT_FOUND";

        expect((await checkNow(event.id)).incident).toBe("NONE");
        expect(await onBackupSince(event.id)).toBeNull();
        expect((await checkNow(event.id)).incident).toBe("OPEN");

        expect(await onBackupSince(event.id)).toBeNull();
      });
    });
  });

  describe("a live stream that stopped or ended (the owner's real-live test, December 2026)", () => {
    // Each test moves the clock on by minutes: a fresh session each time,
    // so the access token never expires part way.
    beforeEach(async () => {
      owner = await api.newOwner();
    });

    afterEach(() => {
      stream.behaviour = "OK";
      stream.media = "LIVE";
    });

    it("finds a playlist that stopped changing, opens an incident, and resolves it once the stream moves again", async () => {
      const event = await monitoredEvent();
      expect(await checkNow(event.id)).toEqual({
        recorded: true,
        incident: "NONE",
      });
      expect((await checkNow(event.id)).incident).toBe("NONE");

      // The encoder stops; the provider still answers, with the last
      // playlist.
      stream.media = "FROZEN";
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect((await checkNow(event.id)).incident).toBe("OPEN");
      const [latest] = await checks(event.id);
      expect(latest).toMatchObject({
        ok: false,
        failure:
          "The live stream has stopped: its playlist has not changed for 30 s",
      });
      expect(await streamCriterion(event.id)).toMatchObject({
        blocking: true,
      });

      stream.media = "LIVE";
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect((await checkNow(event.id)).incident).toBe("RESOLVE");
      expect((await checks(event.id)).map((check) => check.ok)).toEqual([
        true,
        true,
        false,
        false,
        true,
        true,
      ]);
    });

    it("finds a live stream that ended", async () => {
      const event = await monitoredEvent();
      await checkNow(event.id);

      stream.media = "ENDED";
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect((await checkNow(event.id)).incident).toBe("OPEN");
      expect((await checks(event.id))[0]).toMatchObject({
        ok: false,
        failure:
          "The live stream has ended: its playlist says no more is coming",
      });
    });

    it("lets a recording through, which never changes (the demo's sample video)", async () => {
      stream.media = "RECORDING";
      const event = await monitoredEvent();

      for (let check = 0; check < 3; check += 1) {
        expect(await checkNow(event.id)).toEqual({
          recorded: true,
          incident: "NONE",
        });
      }
      expect((await checks(event.id)).every((check) => check.ok)).toBe(true);
    });

    it("follows the manifest to its first variant, which attendees' players load", async () => {
      stream.media = "MISSING";
      const event = await monitoredEvent();

      await checkNow(event.id);

      expect((await checks(event.id))[0]).toMatchObject({
        ok: false,
        httpStatus: 404,
        failure: "Variant playlist: HTTP 404",
      });
    });
  });

  describe("after the end: a stream left running (#11)", () => {
    beforeEach(async () => {
      owner = await api.newOwner();
    });

    afterEach(() => {
      stream.behaviour = "OK";
      stream.backupBehaviour = "OK";
      stream.media = "LIVE";
    });

    /** Completed now, as the lifecycle would leave it. */
    async function completedEvent() {
      const event = await monitoredEvent();
      await database.query(
        "UPDATE events SET status = 'COMPLETED', completed_at = $2 WHERE id = $1",
        [event.id, clock.now()],
      );
      return event;
    }

    const afterEnd = async (eventId: string) =>
      StreamAfterEnd.parse(
        (await api.get(owner, `/events/${eventId}/stream/after-end`)).body,
      );

    it("says whether the stream still runs, and opens no incident when it stops", async () => {
      const event = await completedEvent();
      expect(await afterEnd(event.id)).toMatchObject({
        state: "CHECKING",
        url: stream.url(),
        checkedAt: null,
      });

      await checkNow(event.id);
      expect((await afterEnd(event.id)).state).toBe("STILL_LIVE");

      // Stopped at the encoder: what should happen, not an incident.
      stream.media = "FROZEN";
      await checkNow(event.id);
      expect((await checkNow(event.id)).incident).toBe("NONE");
      expect((await afterEnd(event.id)).state).toBe("STOPPED");
      expect(await incidents(event.id)).toEqual([]);
    });

    it("says whether the backup stream still runs, on its own (FR-ST-5)", async () => {
      const event = await monitoredEvent();
      const backupUrl = stream.url(undefined, "backup.stream.test");
      const set = await api.send(owner, "put", `/events/${event.id}/stream`, {
        url: stream.url(),
        backupUrl,
      });
      expect(set.status, set.text).toBe(200);
      await database.query(
        "UPDATE events SET status = 'COMPLETED', completed_at = $2 WHERE id = $1",
        [event.id, clock.now()],
      );
      expect((await afterEnd(event.id)).backup).toEqual({
        state: "CHECKING",
        url: backupUrl,
        checkedAt: null,
      });

      // The main encoder was stopped; the backup's still sends.
      stream.behaviour = "NOT_FOUND";
      await checkNow(event.id);

      expect(await afterEnd(event.id)).toMatchObject({
        state: "STOPPED",
        url: stream.url(),
        backup: {
          state: "STILL_LIVE",
          url: backupUrl,
          checkedAt: clock.now().toISOString(),
        },
      });

      stream.backupBehaviour = "NOT_FOUND";
      await checkNow(event.id);
      expect((await afterEnd(event.id)).backup?.state).toBe("STOPPED");
    });

    it("says nothing of a recording, which nobody streams", async () => {
      stream.media = "RECORDING";
      const event = await completedEvent();

      await checkNow(event.id);

      expect((await afterEnd(event.id)).state).toBe("NONE");
    });

    it("says nothing before the event has completed", async () => {
      const event = await monitoredEvent();

      expect(await afterEnd(event.id)).toEqual({
        state: "NONE",
        url: stream.url(),
        checkedAt: null,
        checkingUntil: null,
        backup: null,
      });
    });

    it("is scheduled for 30 minutes after the end, and no longer", async () => {
      const scheduledOwner = await api.newOwner("after-end");
      const event = await createEvent(api, scheduledOwner);
      await api.send(scheduledOwner, "put", `/events/${event.id}/stream`, {
        url: stream.url(),
      });
      await database.query(
        "UPDATE events SET stream_url = NULL WHERE id <> $1 AND status = 'COMPLETED'",
        [event.id],
      );
      const scheduler = worker.get(StreamCheckScheduler);
      const due = async (minutesAgo: number) => {
        await database.query(
          "UPDATE events SET status = 'COMPLETED', completed_at = $2 WHERE id = $1",
          [
            event.id,
            new Date(clock.now().getTime() - minutesAgo * 60 * SECOND),
          ],
        );
        const queue = worker
          .get<ReadonlyMap<QueueName, Queue>>(QUEUES)
          .get("stream-checks");
        await queue?.drain();
        await scheduler.scheduleDueChecks();
        const jobs = ((await queue?.getJobs(["waiting"])) ?? []).map((job) =>
          CheckStreamJob.parse(job.data),
        );
        return jobs.some((job) => job.eventId === event.id);
      };

      expect(await due(10)).toBe(true);
      expect(await due(31)).toBe(false);
    });
  });

  it("runs a check job through the consumer", async () => {
    const event = await monitoredEvent();
    stream.behaviour = "OK";

    await worker.get(StreamChecksConsumer).process({
      name: "check",
      data: { eventId: event.id, slot: "2026-12-01T16:00:00.000Z" },
    });

    expect(await checks(event.id)).toHaveLength(1);
  });

  describe("schedule", () => {
    it("enqueues checks for events within an hour of their start, once per slot", async () => {
      // A fresh workspace keeps other tests' events out of the count.
      const scheduledOwner = await api.newOwner("scheduler");
      const at = (iso: string) => ({
        title: iso,
        startsAt: iso,
        endsAt: new Date(Date.parse(iso) + 60 * 60 * SECOND).toISOString(),
        timeZone: "UTC",
      });
      const soon = await createEvent(
        api,
        scheduledOwner,
        at("2026-12-02T10:30:00Z"),
      );
      const later = await createEvent(
        api,
        scheduledOwner,
        at("2026-12-02T12:00:00Z"),
      );
      for (const event of [soon, later]) {
        await api.send(scheduledOwner, "put", `/events/${event.id}/stream`, {
          url: stream.url(),
        });
      }
      await database.query(
        "UPDATE events SET stream_url = NULL WHERE workspace_id <> (SELECT workspace_id FROM events WHERE id = $1)",
        [soon.id],
      );
      const before = clock.now().getTime();
      clock.advance(Date.parse("2026-12-02T10:00:10Z") - before);
      const scheduler = worker.get(StreamCheckScheduler);

      expect(await scheduler.scheduleDueChecks()).toBe(1);
      expect(await scheduler.scheduleDueChecks()).toBe(1);

      const queue = worker
        .get<ReadonlyMap<QueueName, Queue>>(QUEUES)
        .get("stream-checks");
      const jobs = ((await queue?.getJobs(["waiting"])) ?? []).map((job) =>
        CheckStreamJob.parse(job.data),
      );
      expect(jobs.filter((job) => job.eventId === soon.id)).toEqual([
        { eventId: soon.id, slot: "2026-12-02T10:00:00.000Z" },
      ]);
      expect(jobs.some((job) => job.eventId === later.id)).toBe(false);
    });
  });
});
