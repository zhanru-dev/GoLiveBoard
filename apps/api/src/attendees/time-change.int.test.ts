import type { INestApplicationContext } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { EventDetail } from "@goliveboard/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { openEvent } from "../testing/admission.js";
import { ApiClient, type TestSession } from "../testing/api-client.js";
import { seedAttendee } from "../testing/audience-seed.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { CapturingMailer } from "../testing/fakes.js";
import { createTestApp, createTestWorker } from "../testing/test-app.js";
import { MAINTENANCE_JOBS } from "../queues/queues.js";
import { MaintenanceConsumer } from "../worker/maintenance.consumer.js";
import { ReminderSender } from "./reminder-sender.js";
import { TimeChangeNotifier } from "./time-change-notices.js";

const HOUR_MS = 60 * 60 * 1000;

/** A clock the tests set by hand. */
class ManualClock {
  current = new Date();
  now(): Date {
    return this.current;
  }
}

/** The next whole hour, fixed for the file: times are counted from it. */
const BASE = Math.ceil(Date.now() / HOUR_MS) * HOUR_MS;

/** A whole hour this far from BASE, as the API takes it. */
const hoursAhead = (hours: number) =>
  new Date(BASE + hours * HOUR_MS).toISOString();

describe("a change of time (FR-EV-5)", () => {
  let database: TestDatabase;
  let app: NestExpressApplication;
  let worker: INestApplicationContext;
  let api: ApiClient;
  const mailer = new CapturingMailer();
  const clock = new ManualClock();

  beforeAll(async () => {
    database = await createTestDatabase();
    const env = { DATABASE_URL: database.url };
    app = await createTestApp({ env, mailer });
    worker = await createTestWorker({ env, mailer, clock });
    api = new ApiClient(app);
  });

  afterAll(async () => {
    await worker.close();
    await app.close();
    await database.drop();
  });

  const sendDue = () => worker.get(TimeChangeNotifier).sendDue();

  async function current(owner: TestSession, eventId: string) {
    const response = await api.get(owner, `/events/${eventId}`);
    expect(response.status, response.text).toBe(200);
    return EventDetail.parse(response.body);
  }

  async function change(owner: TestSession, eventId: string, body: object) {
    const { version } = await current(owner, eventId);
    const response = await api
      .send(owner, "patch", `/events/${eventId}`, body)
      .set("If-Match", `"${String(version)}"`);
    expect(response.status, response.text).toBe(200);
    return EventDetail.parse(response.body);
  }

  /** An open event starting this many hours from now, an hour long. */
  async function eventIn(hours: number) {
    const owner = await api.newOwner();
    const event = await openEvent(
      api,
      owner,
      { mode: "PUBLIC" },
      {
        title: "Product launch",
        startsAt: hoursAhead(hours),
        endsAt: hoursAhead(hours + 1),
        timeZone: "Europe/London",
      },
    );
    return { owner, event };
  }

  /** The event's notices, or those still to send. */
  async function notices(eventId: string, open = false) {
    const rows = await database.query(
      `SELECT 1 FROM time_change_notices AS notice
       JOIN attendees AS attendee ON attendee.id = notice.attendee_id
       WHERE attendee.event_id = $1 AND ($2 = false OR notice.settled_at IS NULL)`,
      [eventId, open],
    );
    return rows.length;
  }
  const openNotices = (eventId: string) => notices(eventId, true);

  const subjects = (email: string) =>
    mailer.to(email).map(({ subject }) => subject);

  it("emails each confirmed attendee the new time once, when asked", async () => {
    const { owner, event } = await eventIn(72);
    const confirmed = [
      await seedAttendee(database, event.id),
      await seedAttendee(database, event.id),
    ];
    const unconfirmed = [
      await seedAttendee(database, event.id, { status: "PENDING" }),
      await seedAttendee(database, event.id, { status: "REVOKED" }),
    ];
    expect((await current(owner, event.id)).confirmedAttendees).toBe(2);

    const startsAt = hoursAhead(96);
    const endsAt = hoursAhead(98);
    await change(owner, event.id, { startsAt, endsAt, notifyAttendees: true });
    // Two workers at once, then a run that repeats: one email each.
    await Promise.all([sendDue(), sendDue()]);
    expect(await sendDue()).toBe(0);

    const day = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "full",
      timeZone: "Europe/London",
    }).format(new Date(startsAt));
    for (const { email } of confirmed) {
      expect(subjects(email)).toEqual(["New time: Product launch"]);
      expect(mailer.to(email)[0]?.text).toContain(day);
      expect(mailer.to(email)[0]?.text).toContain(`/e/${event.slug}`);
    }
    for (const { email } of unconfirmed) {
      expect(mailer.to(email), email).toEqual([]);
    }
    const [entry] = await database.query<{ after: unknown }>(
      `SELECT after FROM audit_entries
       WHERE event_id = $1 AND action = 'event.attendees_notified'`,
      [event.id],
    );
    expect(entry?.after).toEqual({ recipients: 2, startsAt, endsAt });
  });

  it("goes out with the reminders, every minute", async () => {
    const { owner, event } = await eventIn(72);
    const { email } = await seedAttendee(database, event.id);

    await change(owner, event.id, {
      startsAt: hoursAhead(70),
      notifyAttendees: true,
    });
    await worker
      .get(MaintenanceConsumer)
      .process({ name: MAINTENANCE_JOBS.reminders });

    expect(subjects(email)).toEqual(["New time: Product launch"]);
  });

  it("tells nobody when not asked, or when the time did not change", async () => {
    const { owner, event } = await eventIn(72);
    const { email } = await seedAttendee(database, event.id);

    await change(owner, event.id, { startsAt: hoursAhead(71) });
    await change(owner, event.id, {
      title: "Winter launch",
      notifyAttendees: true,
    });
    await change(owner, event.id, {
      startsAt: hoursAhead(71),
      notifyAttendees: true,
    });
    await sendDue();

    expect(mailer.to(email)).toEqual([]);
    expect(await notices(event.id)).toBe(0);
  });

  it("sends only a time that still holds: a later change settles the emails not yet sent", async () => {
    const { owner, event } = await eventIn(72);
    const { email } = await seedAttendee(database, event.id);

    await change(owner, event.id, {
      startsAt: hoursAhead(70),
      notifyAttendees: true,
    });
    // Changed again, without telling anyone: the first time no longer holds.
    await change(owner, event.id, { startsAt: hoursAhead(71) });
    expect(await openNotices(event.id)).toBe(0);
    await sendDue();
    expect(mailer.to(email)).toEqual([]);

    await change(owner, event.id, {
      startsAt: hoursAhead(69),
      notifyAttendees: true,
    });
    await change(owner, event.id, {
      endsAt: hoursAhead(75),
      notifyAttendees: true,
    });
    // The end moving alone is a change of time too.
    const [latest] = await database.query<{ ends_at: Date }>(
      `SELECT notice.ends_at FROM time_change_notices AS notice
       JOIN attendees AS attendee ON attendee.id = notice.attendee_id
       WHERE attendee.event_id = $1 AND notice.settled_at IS NULL`,
      [event.id],
    );
    expect(latest?.ends_at.toISOString()).toBe(hoursAhead(75));
    await sendDue();

    expect(subjects(email)).toEqual(["New time: Product launch"]);
    const text = mailer.to(email)[0]?.text ?? "";
    const time = (hours: number) =>
      new Intl.DateTimeFormat("en-GB", {
        timeStyle: "short",
        timeZone: "Europe/London",
      }).format(new Date(hoursAhead(hours)));
    expect(text).toContain(time(69));
    expect(text).toContain(time(75));
    expect(text).not.toContain(time(71));
  });

  it("tells nobody about an event that is cancelled or has gone live", async () => {
    const { owner, event } = await eventIn(72);
    const { email } = await seedAttendee(database, event.id);

    await change(owner, event.id, {
      startsAt: hoursAhead(70),
      notifyAttendees: true,
    });
    const cancelled = await api.send(
      owner,
      "post",
      `/events/${event.id}/transitions`,
      { to: "CANCELLED" },
    );
    expect(cancelled.status, cancelled.text).toBe(200);
    // Cancelled before the email went: it does not go.
    await sendDue();
    expect(mailer.to(email)).toEqual([]);
    expect(await openNotices(event.id)).toBe(0);

    // Nor is one written for a cancelled event.
    await change(owner, event.id, {
      startsAt: hoursAhead(71),
      notifyAttendees: true,
    });
    expect(await notices(event.id)).toBe(1);

    // Gone live (early) before the email went: the time no longer matters.
    const early = await eventIn(72);
    const attendee = await seedAttendee(database, early.event.id);
    await change(early.owner, early.event.id, {
      startsAt: hoursAhead(70),
      notifyAttendees: true,
    });
    await database.query(`UPDATE events SET status = 'LIVE' WHERE id = $1`, [
      early.event.id,
    ]);
    await sendDue();
    expect(mailer.to(attendee.email)).toEqual([]);
  });

  it("tells nobody who has lost access by the time it goes", async () => {
    const { owner, event } = await eventIn(72);
    const { id, email } = await seedAttendee(database, event.id);

    await change(owner, event.id, {
      startsAt: hoursAhead(70),
      notifyAttendees: true,
    });
    await database.query(
      `UPDATE attendees SET status = 'REVOKED', revoked_at = now()
       WHERE id = $1`,
      [id],
    );
    await sendDue();

    expect(mailer.to(email)).toEqual([]);
    expect(await openNotices(event.id)).toBe(0);
  });

  it("moves the reminders with the start (FR-AD-5)", async () => {
    clock.current = new Date();
    const { owner, event } = await eventIn(20);
    const { email } = await seedAttendee(database, event.id);
    const reminders = () => worker.get(ReminderSender).sendDue();

    await reminders();
    expect(subjects(email)).toEqual(["Tomorrow: Product launch"]);

    // A day later, it is a day later again; the end moving alone does not
    // repeat a reminder.
    await change(owner, event.id, {
      startsAt: hoursAhead(44),
      endsAt: hoursAhead(45),
    });
    await reminders();
    clock.current = new Date(clock.current.getTime() + 24 * HOUR_MS);
    await reminders();
    await change(owner, event.id, { endsAt: hoursAhead(46) });
    await reminders();

    expect(subjects(email)).toEqual([
      "Tomorrow: Product launch",
      "Tomorrow: Product launch",
    ]);
  });
});
