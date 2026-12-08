import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  BackupState,
  LiveOps,
  ProblemDetails,
  WatchInfo,
} from "@goliveboard/contracts";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

import { ATTENDEE_COOKIE } from "../attendees/attendee-cookies.js";
import { openEvent, PublicClient, registration } from "../testing/admission.js";
import {
  ApiClient,
  type TestSession,
  tokenFromEmail,
  uniqueEmail,
} from "../testing/api-client.js";
import { TEST_S3_BUCKET, TEST_S3_CREDENTIALS } from "../testing/containers.js";
import { cookieHeader } from "../testing/cookies.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { memberOf, prepareForLaunch } from "../testing/events.js";
import { CapturingMailer } from "../testing/fakes.js";
import { listen, RealtimeClient, streamKey } from "../testing/realtime.js";
import { createTestApp } from "../testing/test-app.js";

let addressCounter = 0;
const newAddress = () => `198.18.10.${String((addressCounter += 1) % 250)}`;
const STREAM = "https://stream.example.com/index.m3u8";
const BACKUP = "https://backup.example.com/index.m3u8";
/** Every instance reads the signals each second (RealtimeGateway). */
const SIGNAL_MS = 5_000;

describe(
  "moving attendees to the backup stream and back (FR-ST-5)",
  { timeout: 30_000 },
  () => {
    let database: TestDatabase;
    let app: NestExpressApplication;
    let url: string;
    const mailer = new CapturingMailer();
    const clients: RealtimeClient[] = [];

    beforeAll(async () => {
      database = await createTestDatabase();
      app = await createTestApp({
        env: {
          DATABASE_URL: database.url,
          VALKEY_URL: inject("valkeyUrl"),
          TRUST_PROXY_HOPS: "1",
          S3_ENDPOINT: inject("s3Endpoint"),
          S3_BUCKET: TEST_S3_BUCKET,
          S3_ACCESS_KEY_ID: TEST_S3_CREDENTIALS.accessKeyId,
          S3_SECRET_ACCESS_KEY: TEST_S3_CREDENTIALS.secretAccessKey,
          S3_FORCE_PATH_STYLE: "true",
        },
        mailer,
      });
      url = await listen(app);
    });

    afterAll(async () => {
      for (const client of clients) {
        client.close();
      }
      await app.close();
      await database.drop();
    });

    /** A live event with a backup stream (set directly, as checked). */
    async function liveEvent({ backup = true } = {}) {
      const api = new ApiClient(app, newAddress());
      const owner = await api.newOwner();
      const event = await openEvent(api, owner);
      await prepareForLaunch(api, database, owner, event.id, new Date());
      if (backup) {
        await database.query(
          "UPDATE events SET backup_stream_url = $2 WHERE id = $1",
          [event.id, BACKUP],
        );
      }
      for (const to of ["READY", "LIVE"]) {
        const moved = await api.send(
          owner,
          "post",
          `/events/${event.id}/transitions`,
          { to },
        );
        expect(moved.status, moved.text).toBe(200);
      }
      return { api, owner, event };
    }

    async function attendee(slug: string) {
      const email = uniqueEmail("att");
      const browser = new PublicClient(app, newAddress());
      await browser.register(slug, registration(email));
      const verified = await browser.verify(
        tokenFromEmail(mailer.to(email).at(-1)?.text ?? ""),
      );
      const token = verified.attendee?.cookie(ATTENDEE_COOKIE);
      if (verified.attendee === undefined || token === undefined) {
        throw new Error(`Verification failed: ${verified.response.text}`);
      }
      const live = await RealtimeClient.connect(url, {
        cookie: cookieHeader({ [ATTENDEE_COOKIE]: token }),
        ip: newAddress(),
      });
      clients.push(live);
      expect(await live.join(slug)).toMatchObject({ ok: true });
      const watch = async () =>
        WatchInfo.parse(
          (await verified.attendee?.get(`/public/events/${slug}/watch`))?.body,
        );
      return { live, watch };
    }

    const move = (
      api: ApiClient,
      session: TestSession,
      eventId: string,
      onBackup: boolean,
    ) => api.send(session, "put", `/events/${eventId}/backup`, { onBackup });

    const audit = (eventId: string) =>
      database.query<{ action: string; after: unknown }>(
        "SELECT action, after FROM audit_entries WHERE event_id = $1 AND action LIKE 'event.backup_%' ORDER BY id",
        [eventId],
      );

    it("gives every attendee the backup at once, and the main stream back", async () => {
      const { api, owner, event } = await liveEvent();
      const { live, watch } = await attendee(event.slug);
      expect(await watch()).toMatchObject({
        onBackup: false,
        streamUrl: STREAM,
      });

      const moved = await move(api, owner, event.id, true);

      expect(moved.status, moved.text).toBe(200);
      expect(BackupState.parse(moved.body)).toMatchObject({ onBackup: true });
      // The page is told without a reload, and plays the backup.
      await expect
        .poll(() => live.statusChanges.at(-1), { timeout: SIGNAL_MS })
        .toEqual({
          slug: event.slug,
          status: "LIVE",
          onHold: false,
          onBackup: true,
          streamKey: streamKey(BACKUP),
        });
      expect(await watch()).toMatchObject({
        status: "LIVE",
        onBackup: true,
        streamUrl: BACKUP,
        streamKey: streamKey(BACKUP),
      });

      const back = await move(api, owner, event.id, false);

      expect(BackupState.parse(back.body)).toEqual({
        onBackup: false,
        since: null,
      });
      await expect
        .poll(() => live.statusChanges.at(-1), { timeout: SIGNAL_MS })
        .toEqual({
          slug: event.slug,
          status: "LIVE",
          onHold: false,
          onBackup: false,
          streamKey: streamKey(STREAM),
        });
      expect(await watch()).toMatchObject({
        onBackup: false,
        streamUrl: STREAM,
      });
      expect(live.connected).toBe(true);
      expect(await audit(event.id)).toEqual([
        {
          action: "event.backup_started",
          after: { onBackup: true, automatic: false },
        },
        {
          action: "event.backup_ended",
          after: { onBackup: false, automatic: false },
        },
      ]);
    });

    it("leaves the holding slate on top: on hold, the page has no stream", async () => {
      const { api, owner, event } = await liveEvent();
      const { watch } = await attendee(event.slug);
      await move(api, owner, event.id, true);

      await api.send(owner, "put", `/events/${event.id}/hold`, {
        onHold: true,
      });

      expect(await watch()).toMatchObject({
        onHold: true,
        onBackup: true,
        streamUrl: null,
      });
    });

    it("sets what is asked, so asking twice changes and records nothing more", async () => {
      const { api, owner, event } = await liveEvent();

      const first = BackupState.parse(
        (await move(api, owner, event.id, true)).body,
      );
      const second = BackupState.parse(
        (await move(api, owner, event.id, true)).body,
      );

      expect(second).toEqual(first);
      expect(await audit(event.id)).toHaveLength(1);
    });

    it("shows it in the operations room, with its moments in the timeline", async () => {
      const { api, owner, event } = await liveEvent();
      await move(api, owner, event.id, true);

      const room = LiveOps.parse(
        (await api.get(owner, `/events/${event.id}/live-ops`)).body,
      );
      expect(room.event.onBackup).toBe(true);

      await move(api, owner, event.id, false);
      const after = LiveOps.parse(
        (await api.get(owner, `/events/${event.id}/live-ops`)).body,
      );
      expect(after.event.onBackup).toBe(false);
      expect(after.timeline.slice(-2)).toMatchObject([
        { kind: "BACKUP_STARTED", automatic: false },
        { kind: "BACKUP_ENDED", automatic: false },
      ]);
    });

    it("ends with the live event", async () => {
      const { api, owner, event } = await liveEvent();
      await move(api, owner, event.id, true);

      const completed = await api.send(
        owner,
        "post",
        `/events/${event.id}/transitions`,
        { to: "COMPLETED" },
      );

      expect(completed.status, completed.text).toBe(200);
      const [row] = await database.query<{ on_backup_since: Date | null }>(
        "SELECT on_backup_since FROM events WHERE id = $1",
        [event.id],
      );
      expect(row?.on_backup_since).toBeNull();
    });

    it("is refused without a backup stream, while back to the main one is already so", async () => {
      const { api, owner, event } = await liveEvent({ backup: false });

      const response = await move(api, owner, event.id, true);

      expect(response.status).toBe(409);
      expect(ProblemDetails.parse(response.body).code).toBe(
        "BACKUP_STREAM_NOT_SET",
      );
      const back = await move(api, owner, event.id, false);
      expect(back.status, back.text).toBe(200);
      expect(await audit(event.id)).toEqual([]);
    });

    it("is refused while the event is not live", async () => {
      const api = new ApiClient(app, newAddress());
      const owner = await api.newOwner();
      const event = await openEvent(api, owner);

      const response = await move(api, owner, event.id, true);

      expect(response.status).toBe(409);
      expect(ProblemDetails.parse(response.body).code).toBe("EVENT_NOT_LIVE");
      expect(await audit(event.id)).toEqual([]);
    });

    it("is for Managers and Owners: an Analyst only watches", async () => {
      const { api, owner, event } = await liveEvent();
      const analyst = await memberOf(api, mailer, owner, "ANALYST");

      const response = await move(api, analyst, event.id, true);

      expect(response.status).toBe(403);
      expect(await audit(event.id)).toEqual([]);
    });
  },
);
