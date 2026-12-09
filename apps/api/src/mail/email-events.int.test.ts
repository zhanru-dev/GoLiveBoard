import { generateKeyPairSync, randomUUID, sign } from "node:crypto";

import type { NestExpressApplication } from "@nestjs/platform-express";
import { AttendeePage, ProblemDetails } from "@goliveboard/contracts";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";

import { openEvent, PublicClient, registration } from "../testing/admission.js";
import {
  ApiClient,
  type TestSession,
  uniqueEmail,
} from "../testing/api-client.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { CapturingMailer } from "../testing/fakes.js";
import { createTestApp } from "../testing/test-app.js";
import type { MailMessage } from "./mailer.js";
import { SnsMessage, stringToSign } from "./domain/sns-message.js";
import { SnsPeer } from "./sns-peer.js";

const ACCOUNT = "123456789012";
const TOPIC = `arn:aws:sns:eu-west-2:${ACCOUNT}:goliveboard-test-events`;
const CERT_URL =
  "https://sns.eu-west-2.amazonaws.com/SimpleNotificationService-test.pem";
const SUBSCRIBE_URL = `https://sns.eu-west-2.amazonaws.com/?Action=ConfirmSubscription&TopicArn=${TOPIC}&Token=t`;

/** SNS as the site meets it: a key it signs with, and what it was asked. */
class FakeSns extends SnsPeer {
  private readonly keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  readonly certificates: string[] = [];
  readonly confirmed: string[] = [];

  certificate(url: string): Promise<string> {
    this.certificates.push(url);
    if (url.includes("broken")) {
      return Promise.resolve("not a certificate");
    }
    return Promise.resolve(
      this.keys.publicKey.export({ type: "spki", format: "pem" }),
    );
  }

  confirm(subscribeUrl: string): Promise<void> {
    this.confirmed.push(subscribeUrl);
    return Promise.resolve();
  }

  accountId(): Promise<string> {
    return Promise.resolve(ACCOUNT);
  }

  /** A message as SNS would post it, signed. */
  signed(fields: Record<string, string>): Record<string, string> {
    const message = {
      MessageId: randomUUID(),
      TopicArn: TOPIC,
      Timestamp: new Date().toISOString(),
      SignatureVersion: "2",
      SigningCertURL: CERT_URL,
      Signature: "unsigned",
      ...fields,
    };
    const signature = sign(
      "sha256",
      Buffer.from(stringToSign(SnsMessage.parse(message)), "utf8"),
      this.keys.privateKey,
    ).toString("base64");
    return { ...message, Signature: signature };
  }
}

/** A mailer that can be told to refuse, as SES does. */
class SwitchableMailer extends CapturingMailer {
  refusing = false;

  override send(message: MailMessage): Promise<void> {
    if (this.refusing) {
      return Promise.reject(new Error("Message rejected"));
    }
    return super.send(message);
  }
}

let addressCounter = 0;
const newAddress = () => `198.18.1.${String((addressCounter += 1) % 250)}`;

/**
 * An SES event about the email to an attendee sent at `at`, as SNS's
 * message text. `extra` replaces the report's own details.
 */
function sesEvent(
  attendeeId: string,
  eventType: string,
  at: string,
  extra: object = {},
): string {
  const details: Record<string, object> = {
    Delivery: { delivery: { timestamp: at } },
    DeliveryDelay: { deliveryDelay: { timestamp: at } },
    Complaint: { complaint: { timestamp: at } },
    Bounce: {
      bounce: {
        timestamp: at,
        bounceType: "Permanent",
        bounceSubType: "NoEmail",
      },
    },
  };
  return JSON.stringify({
    eventType,
    mail: {
      timestamp: at,
      messageId: "ses-1",
      tags: { attendee: [attendeeId] },
    },
    ...details[eventType],
    ...extra,
  });
}

describe("what became of each email to an attendee (FR-AD-7)", () => {
  let database: TestDatabase;
  let app: NestExpressApplication;
  const mailer = new SwitchableMailer();
  const sns = new FakeSns();

  beforeAll(async () => {
    database = await createTestDatabase();
    app = await createTestApp({
      env: {
        DATABASE_URL: database.url,
        VALKEY_URL: inject("valkeyUrl"),
        TRUST_PROXY_HOPS: "1",
        MAIL_TRANSPORT: "ses",
        SES_REGION: "eu-west-2",
        SES_CONFIGURATION_SET: "goliveboard-test",
      },
      mailer,
      snsPeer: sns,
    });
  });

  afterAll(async () => {
    await app.close();
    await database.drop();
  });

  /** Posts as SNS does: text/plain, no session, no Origin. */
  const post = (body: object | string) =>
    request(app.getHttpServer())
      .post("/api/v1/email-events")
      .set("Content-Type", "text/plain; charset=UTF-8")
      .send(typeof body === "string" ? body : JSON.stringify(body));

  const notification = (message: string) =>
    sns.signed({ Type: "Notification", Message: message });

  /** An Owner's open event, and an attendee who registered for it. */
  async function registered() {
    const api = new ApiClient(app, newAddress());
    const owner = await api.newOwner();
    const event = await openEvent(api, owner);
    const email = uniqueEmail("delivery");
    await new PublicClient(app, newAddress()).register(
      event.slug,
      registration(email),
    );
    const [row] = await database.query<{ id: string }>(
      "SELECT id FROM attendees WHERE email = $1",
      [email],
    );
    return { api, owner, event, email, id: row?.id ?? "" };
  }

  async function delivery(api: ApiClient, owner: TestSession, eventId: string) {
    const page = AttendeePage.parse(
      (await api.get(owner, `/events/${eventId}/attendees`)).body,
    );
    return page.items[0]?.emailDelivery;
  }

  it("keeps what SES says became of an attendee's email, for staff to see", async () => {
    const { api, owner, event, email, id } = await registered();
    // The confirmation is tagged with who it is for, and kept as sent.
    expect(mailer.to(email).at(-1)?.tags).toEqual({ attendee: id });
    await vi.waitFor(async () => {
      expect(await delivery(api, owner, event.id)).toMatchObject({
        status: "SENT",
        reason: null,
      });
    });
    const sentAt = (await delivery(api, owner, event.id))?.at ?? "";
    const later = (seconds: number) =>
      new Date(Date.parse(sentAt) + seconds * 1000).toISOString();

    const delivered = await post(
      notification(sesEvent(id, "Delivery", later(2))),
    );
    expect(delivered.status).toBe(204);
    expect(await delivery(api, owner, event.id)).toEqual({
      status: "DELIVERED",
      at: later(2),
      reason: null,
    });

    // A later email bounced: that is what counts now.
    await post(notification(sesEvent(id, "Bounce", later(60))));
    expect(await delivery(api, owner, event.id)).toEqual({
      status: "BOUNCED",
      at: later(60),
      reason: "NO_SUCH_ADDRESS",
    });

    // A report that arrives late, about an earlier email, changes nothing.
    expect(
      (await post(notification(sesEvent(id, "Delivery", later(30))))).status,
    ).toBe(204);
    expect(await delivery(api, owner, event.id)).toMatchObject({
      status: "BOUNCED",
    });
  });

  it("counts, for one email, its last stage, whatever times SES gives (the live check, December 2026)", async () => {
    const { api, owner, event, id } = await registered();
    await vi.waitFor(async () => {
      expect(await delivery(api, owner, event.id)).toMatchObject({
        status: "SENT",
      });
    });
    const sentAt = Date.parse((await delivery(api, owner, event.id))?.at ?? "");
    const time = (ms: number) => new Date(sentAt + ms).toISOString();
    const email = time(1000);

    await post(
      notification(
        sesEvent(id, "Delivery", email, {
          delivery: { timestamp: time(3000) },
        }),
      ),
    );
    // The complaint carries the receiving server's time, which can be
    // earlier than SES's delivery: it still comes after.
    await post(
      notification(
        sesEvent(id, "Complaint", email, {
          complaint: { timestamp: time(500) },
        }),
      ),
    );
    expect(await delivery(api, owner, event.id)).toEqual({
      status: "COMPLAINED",
      at: email,
      reason: null,
    });

    // A delay reported late, about the same email, undoes nothing.
    await post(notification(sesEvent(id, "DeliveryDelay", email)));
    expect(await delivery(api, owner, event.id)).toMatchObject({
      status: "COMPLAINED",
    });
  });

  it("says so when the mail service refuses an email", async () => {
    mailer.refusing = true;
    try {
      const { api, owner, event } = await registered();
      await vi.waitFor(async () => {
        expect(await delivery(api, owner, event.id)).toMatchObject({
          status: "NOT_SENT",
        });
      });
    } finally {
      mailer.refusing = false;
    }
  });

  it("keeps nothing of an erased attendee's email", async () => {
    const { api, owner, event, id } = await registered();
    await vi.waitFor(async () => {
      expect(await delivery(api, owner, event.id)).not.toBeNull();
    });
    await api.send(owner, "post", `/events/${event.id}/attendees/${id}/erase`);

    await post(
      notification(
        sesEvent(id, "Complaint", new Date(Date.now() + 60_000).toISOString()),
      ),
    );

    expect(await delivery(api, owner, event.id)).toBeNull();
    const [row] = await database.query<{ email_status: string | null }>(
      "SELECT email_status FROM attendees WHERE id = $1",
      [id],
    );
    expect(row?.email_status).toBeNull();
  });

  it("refuses what SNS did not sign, or signed for someone else's topic", async () => {
    const { api, owner, event, id } = await registered();
    await vi.waitFor(async () => {
      expect(await delivery(api, owner, event.id)).toMatchObject({
        status: "SENT",
      });
    });
    const later = new Date(Date.now() + 60_000).toISOString();
    const genuine = notification(sesEvent(id, "Complaint", later));
    const certificates = sns.certificates.length;

    const refusals = [
      // Changed after it was signed.
      { ...genuine, Message: sesEvent(id, "Delivery", later) },
      // Signed by SNS, for a topic in another account.
      sns.signed({
        Type: "Notification",
        TopicArn: "arn:aws:sns:eu-west-2:999999999999:goliveboard-test-events",
        Message: sesEvent(id, "Complaint", later),
      }),
      // A certificate from anywhere but SNS is not even fetched.
      { ...genuine, SigningCertURL: "https://evil.example/cert.pem" },
      // One that cannot be read proves nothing.
      {
        ...genuine,
        SigningCertURL: "https://sns.eu-west-2.amazonaws.com/broken.pem",
      },
    ];
    for (const body of refusals) {
      const response = await post(body);
      expect(response.status).toBe(403);
      expect(ProblemDetails.parse(response.body).code).toBe("FORBIDDEN");
    }
    expect(sns.certificates.slice(certificates)).not.toContain(
      "https://evil.example/cert.pem",
    );
    expect((await post("not json")).status).toBe(400);
    expect(await delivery(api, owner, event.id)).toMatchObject({
      status: "SENT",
    });
  });

  it("confirms its subscription, only through SNS's own link", async () => {
    const confirmation = (subscribeUrl: string) =>
      sns.signed({
        Type: "SubscriptionConfirmation",
        Token: "t",
        Message: "You have chosen to subscribe.",
        SubscribeURL: subscribeUrl,
      });

    expect((await post(confirmation(SUBSCRIBE_URL))).status).toBe(204);
    expect(
      (await post(confirmation("https://evil.example/?Action=x"))).status,
    ).toBe(403);

    expect(sns.confirmed).toEqual([SUBSCRIBE_URL]);
  });

  it("is not there where mail does not go through SES", async () => {
    const plain = await createTestApp({
      env: {
        DATABASE_URL: database.url,
        VALKEY_URL: inject("valkeyUrl"),
      },
      snsPeer: sns,
    });
    try {
      const response = await request(plain.getHttpServer())
        .post("/api/v1/email-events")
        .set("Content-Type", "text/plain")
        .send(
          JSON.stringify(
            notification(
              sesEvent(randomUUID(), "Delivery", new Date().toISOString()),
            ),
          ),
        );
      expect(response.status).toBe(404);
    } finally {
      await plain.close();
    }
  });
});
