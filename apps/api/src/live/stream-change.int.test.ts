import type { NestExpressApplication } from "@nestjs/platform-express";
import { WatchInfo } from "@goliveboard/contracts";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

import { ATTENDEE_COOKIE } from "../attendees/attendee-cookies.js";
import { openEvent, PublicClient, registration } from "../testing/admission.js";
import {
  ApiClient,
  tokenFromEmail,
  uniqueEmail,
} from "../testing/api-client.js";
import { TEST_S3_BUCKET, TEST_S3_CREDENTIALS } from "../testing/containers.js";
import { cookieHeader } from "../testing/cookies.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { prepareForLaunch } from "../testing/events.js";
import { CapturingMailer } from "../testing/fakes.js";
import { listen, RealtimeClient, streamKey } from "../testing/realtime.js";
import { createTestApp } from "../testing/test-app.js";
import { TestStream } from "../testing/test-stream.js";

let addressCounter = 0;
const newAddress = () => `198.18.11.${String((addressCounter += 1) % 250)}`;
/** Every instance reads the signals each second (RealtimeGateway). */
const SIGNAL_MS = 5_000;

describe(
  "a stream changed while live reaches attendees without a reload",
  { timeout: 30_000 },
  () => {
    let database: TestDatabase;
    let stream: TestStream;
    let app: NestExpressApplication;
    let url: string;
    const mailer = new CapturingMailer();
    const clients: RealtimeClient[] = [];

    beforeAll(async () => {
      database = await createTestDatabase();
      stream = await TestStream.start();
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
        safeHttp: stream.clientOptions(),
      });
      url = await listen(app);
    });

    afterAll(async () => {
      for (const client of clients) {
        client.close();
      }
      await app.close();
      await stream.stop();
      await database.drop();
    });

    async function liveEvent() {
      const api = new ApiClient(app, newAddress());
      const owner = await api.newOwner();
      const event = await openEvent(api, owner);
      await prepareForLaunch(api, database, owner, event.id, new Date());
      for (const to of ["READY", "LIVE"]) {
        const moved = await api.send(
          owner,
          "post",
          `/events/${event.id}/transitions`,
          { to },
        );
        expect(moved.status, moved.text).toBe(200);
      }
      // The test stream's address, which the SSRF check can resolve here.
      await database.query("UPDATE events SET stream_url = $2 WHERE id = $1", [
        event.id,
        main(),
      ]);
      const setStream = async (body: object) => {
        const response = await api.send(
          owner,
          "put",
          `/events/${event.id}/stream`,
          body,
        );
        expect(response.status, response.text).toBe(200);
      };
      const send = (method: "put", path: string, body: object) =>
        api.send(owner, method, path, body);
      return { event, setStream, send };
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

    const main = () => stream.url();

    /** Long enough for a signal to have been read (one read a second). */
    const quiet = () => new Promise((resolve) => setTimeout(resolve, 2_500));

    it("tells attendees' pages the new stream, which the watch information gives", async () => {
      const { event, setStream } = await liveEvent();
      const { live, watch } = await attendee(event.slug);
      expect(await watch()).toMatchObject({
        streamUrl: main(),
        streamKey: streamKey(main()),
      });
      // Going live is announced first, with the stream of the moment: its
      // signal must not be the one that carries the change.
      await quiet();
      const changed = stream.url("/changed/index.m3u8");

      await setStream({ url: changed });

      await expect
        .poll(() => live.statusChanges.at(-1), { timeout: SIGNAL_MS })
        .toEqual({
          slug: event.slug,
          status: "LIVE",
          onHold: false,
          onBackup: false,
          streamKey: streamKey(changed),
        });
      expect(await watch()).toMatchObject({
        streamUrl: changed,
        streamKey: streamKey(changed),
      });
    });

    it("tells them nothing when a stream they are not given changes", async () => {
      const { event, setStream, send } = await liveEvent();
      const { live } = await attendee(event.slug);
      await quiet();
      // Every announcement, repeats too: a needless one is a page told.
      const before = live.statuses.length;

      // A backup set beside the main stream they watch...
      await setStream({
        url: main(),
        backupUrl: stream.url(undefined, "backup.stream.test"),
      });
      await quiet();
      expect(live.statuses).toHaveLength(before);

      // ...and, on hold, the main stream changed: they see the slate.
      await send("put", `/events/${event.id}/hold`, { onHold: true });
      await expect
        .poll(() => live.statuses.length, { timeout: SIGNAL_MS })
        .toBe(before + 1);
      await setStream({ url: stream.url("/changed/index.m3u8") });
      await quiet();
      expect(live.statuses).toHaveLength(before + 1);
    });

    it("gives them the new backup when it changes while they watch it (FR-ST-5)", async () => {
      const { event, setStream, send } = await liveEvent();
      const { live, watch } = await attendee(event.slug);
      const first = stream.url(undefined, "backup.stream.test");
      const second = stream.url("/second/index.m3u8", "backup.stream.test");
      await setStream({ url: main(), backupUrl: first });
      const moved = await send("put", `/events/${event.id}/backup`, {
        onBackup: true,
      });
      expect(moved.status, moved.text).toBe(200);
      await expect
        .poll(() => live.statusChanges.at(-1)?.streamKey, {
          timeout: SIGNAL_MS,
        })
        .toBe(streamKey(first));

      await setStream({ url: main(), backupUrl: second });

      await expect
        .poll(() => live.statusChanges.at(-1)?.streamKey, {
          timeout: SIGNAL_MS,
        })
        .toBe(streamKey(second));
      expect(await watch()).toMatchObject({
        onBackup: true,
        streamUrl: second,
      });
    });
  },
);
