import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  HoldState,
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
const newAddress = () => `198.18.9.${String((addressCounter += 1) % 250)}`;
const STREAM = "https://stream.example.com/index.m3u8";
/** Every instance reads the signals each second (RealtimeGateway). */
const SIGNAL_MS = 5_000;

describe(
  "the holding slate in place of the stream (FR-RN-9)",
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

    const hold = (
      api: ApiClient,
      session: TestSession,
      eventId: string,
      onHold: boolean,
    ) => api.send(session, "put", `/events/${eventId}/hold`, { onHold });

    const audit = (eventId: string) =>
      database.query<{ action: string }>(
        "SELECT action FROM audit_entries WHERE event_id = $1 AND action LIKE 'event.hold_%' ORDER BY id",
        [eventId],
      );

    it("puts the slate up for every attendee at once, and the stream back", async () => {
      const { api, owner, event } = await liveEvent();
      const { live, watch } = await attendee(event.slug);
      expect(await watch()).toMatchObject({ onHold: false, streamUrl: STREAM });

      const up = await hold(api, owner, event.id, true);

      expect(up.status, up.text).toBe(200);
      expect(HoldState.parse(up.body)).toMatchObject({ onHold: true });
      // The page is told without a reload, and has no stream to play.
      await expect
        .poll(() => live.statusChanges.at(-1), { timeout: SIGNAL_MS })
        .toEqual({
          slug: event.slug,
          status: "LIVE",
          onHold: true,
          onBackup: false,
          streamKey: null,
        });
      expect(await watch()).toMatchObject({
        status: "LIVE",
        onHold: true,
        streamUrl: null,
      });

      const down = await hold(api, owner, event.id, false);

      expect(HoldState.parse(down.body)).toEqual({
        onHold: false,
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
      expect(await watch()).toMatchObject({ onHold: false, streamUrl: STREAM });
      expect(live.connected).toBe(true);
      expect((await audit(event.id)).map(({ action }) => action)).toEqual([
        "event.hold_started",
        "event.hold_ended",
      ]);
    });

    it("sets what is asked, so asking twice changes and records nothing more", async () => {
      const { api, owner, event } = await liveEvent();

      const first = HoldState.parse(
        (await hold(api, owner, event.id, true)).body,
      );
      const second = HoldState.parse(
        (await hold(api, owner, event.id, true)).body,
      );

      expect(second).toEqual(first);
      expect(await audit(event.id)).toHaveLength(1);
    });

    it("shows it in the operations room, with its moments in the timeline", async () => {
      const { api, owner, event } = await liveEvent();
      await hold(api, owner, event.id, true);

      const room = LiveOps.parse(
        (await api.get(owner, `/events/${event.id}/live-ops`)).body,
      );
      expect(room.event.onHold).toBe(true);

      await hold(api, owner, event.id, false);
      const after = LiveOps.parse(
        (await api.get(owner, `/events/${event.id}/live-ops`)).body,
      );
      expect(after.event.onHold).toBe(false);
      expect(
        after.timeline.map((moment) =>
          moment.kind === "STATUS_CHANGED" ? moment.to : moment.kind,
        ),
      ).toEqual(["CONFIGURING", "READY", "LIVE", "HOLD_STARTED", "HOLD_ENDED"]);
    });

    it("ends with the live event", async () => {
      const { api, owner, event } = await liveEvent();
      await hold(api, owner, event.id, true);

      const completed = await api.send(
        owner,
        "post",
        `/events/${event.id}/transitions`,
        { to: "COMPLETED" },
      );

      expect(completed.status, completed.text).toBe(200);
      const [row] = await database.query<{ on_hold_since: Date | null }>(
        "SELECT on_hold_since FROM events WHERE id = $1",
        [event.id],
      );
      expect(row?.on_hold_since).toBeNull();
    });

    it("is refused while the event is not live", async () => {
      const api = new ApiClient(app, newAddress());
      const owner = await api.newOwner();
      const event = await openEvent(api, owner);

      const response = await hold(api, owner, event.id, true);

      expect(response.status).toBe(409);
      expect(ProblemDetails.parse(response.body).code).toBe("EVENT_NOT_LIVE");
      expect(await audit(event.id)).toEqual([]);
    });

    it("is for Managers and Owners: an Analyst only watches", async () => {
      const { api, owner, event } = await liveEvent();
      const analyst = await memberOf(api, mailer, owner, "ANALYST");

      const response = await hold(api, analyst, event.id, true);

      expect(response.status).toBe(403);
      expect(await audit(event.id)).toEqual([]);
    });
  },
);
