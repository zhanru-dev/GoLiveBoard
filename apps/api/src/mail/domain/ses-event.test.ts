import { describe, expect, it } from "vitest";

import { bounceReason, deliveryReport } from "./ses-event.js";

const ATTENDEE = "0195f0a0-0000-7000-8000-0000000000a1";
const SENT_AT = "2026-12-08T21:00:00.000Z";
const LATER = "2026-12-08T21:00:05.000Z";

function sesEvent(eventType: string, extra: object = {}, tags = {}) {
  return JSON.stringify({
    eventType,
    mail: {
      timestamp: SENT_AT,
      messageId: "ses-1",
      tags: { "ses:configuration-set": ["set"], attendee: [ATTENDEE], ...tags },
    },
    ...extra,
  });
}

describe("deliveryReport", () => {
  it.each([
    ["Delivery", { delivery: { timestamp: LATER } }, "DELIVERED", null],
    [
      "DeliveryDelay",
      { deliveryDelay: { timestamp: LATER, delayType: "MailboxFull" } },
      "DELAYED",
      null,
    ],
    [
      "Bounce",
      {
        bounce: {
          timestamp: LATER,
          bounceType: "Permanent",
          bounceSubType: "NoEmail",
        },
      },
      "BOUNCED",
      "NO_SUCH_ADDRESS",
    ],
    ["Complaint", { complaint: { timestamp: LATER } }, "COMPLAINED", null],
  ] as const)(
    "reads %s as %s, for the email sent when SES says",
    (type, extra, status, reason) => {
      expect(deliveryReport(sesEvent(type, extra))).toEqual({
        attendeeId: ATTENDEE,
        status,
        reason,
        // The email's own time, not the report's: every report on one
        // email names the same email.
        at: new Date(SENT_AT),
      });
    },
  );

  it("reads a message SES refused to send as not sent, at the time it was sent", () => {
    expect(
      deliveryReport(sesEvent("Reject", { reject: { reason: "Bad content" } })),
    ).toMatchObject({ status: "NOT_SENT", at: new Date(SENT_AT) });
  });

  it("ignores mail to anyone but an attendee, and what says nothing of delivery", () => {
    expect(
      deliveryReport(
        sesEvent(
          "Delivery",
          { delivery: { timestamp: LATER } },
          {
            attendee: [],
          },
        ),
      ),
    ).toBeNull();
    expect(
      deliveryReport(
        sesEvent(
          "Delivery",
          { delivery: { timestamp: LATER } },
          {
            attendee: ["not-an-id"],
          },
        ),
      ),
    ).toBeNull();
    expect(deliveryReport(sesEvent("Open"))).toBeNull();
    expect(deliveryReport(sesEvent("Send"))).toBeNull();
    // A report type without its details is not guessed at.
    expect(deliveryReport(sesEvent("Bounce"))).toBeNull();
  });

  it("throws on what is not an SES event", () => {
    expect(() => deliveryReport("{}")).toThrow();
    expect(() => deliveryReport("not json")).toThrow();
  });
});

describe("bounceReason", () => {
  it.each([
    ["Permanent", "NoEmail", "NO_SUCH_ADDRESS"],
    ["Permanent", "Suppressed", "SUPPRESSED"],
    ["Permanent", "OnAccountSuppressionList", "SUPPRESSED"],
    ["Permanent", "UnsubscribedRecipient", "UNSUBSCRIBED"],
    ["Permanent", "General", "REFUSED"],
    ["Transient", "MailboxFull", "MAILBOX_FULL"],
    ["Transient", "MessageTooLarge", "TOO_LARGE"],
    ["Transient", "ContentRejected", "REJECTED_AS_UNWANTED"],
    ["Transient", "AttachmentRejected", "REJECTED_AS_UNWANTED"],
    ["Transient", "General", "REFUSED"],
    ["Undetermined", "Undetermined", "REFUSED"],
  ] as const)("%s/%s is %s", (type, subType, reason) => {
    expect(bounceReason(type, subType)).toBe(reason);
  });
});
