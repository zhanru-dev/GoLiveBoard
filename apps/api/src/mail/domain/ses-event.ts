import type {
  EmailBounceReason,
  EmailDeliveryStatus,
} from "@goliveboard/contracts";
import { z } from "zod";

/** The tag that names the attendee an email was for (attendee-mail.ts). */
export const ATTENDEE_TAG = "attendee";

const Timestamped = z.object({ timestamp: z.iso.datetime({ offset: true }) });

/**
 * An Amazon SES event, as a configuration set publishes it to SNS: only the
 * fields used here. Unknown event types (opens, clicks) are let through and
 * ignored.
 */
const SesEvent = z.object({
  eventType: z.string(),
  mail: z.object({
    timestamp: z.iso.datetime({ offset: true }),
    tags: z.record(z.string(), z.array(z.string())).default({}),
  }),
  bounce: Timestamped.extend({
    bounceType: z.string(),
    bounceSubType: z.string(),
  }).optional(),
  complaint: Timestamped.optional(),
  delivery: Timestamped.optional(),
  deliveryDelay: Timestamped.optional(),
});

/** What an SES event says about the email to one attendee. */
export interface DeliveryReport {
  readonly attendeeId: string;
  readonly status: EmailDeliveryStatus;
  readonly reason: EmailBounceReason | null;
  /** When SES says it happened. */
  readonly at: Date;
}

/**
 * Reads an SES event (the SNS message's text): a report on an email to an
 * attendee, or null for an email to anyone else (staff, invitations) and
 * for events that say nothing about delivery (a send, an open).
 *
 * @throws when the text is not an SES event
 */
export function deliveryReport(text: string): DeliveryReport | null {
  const event = SesEvent.parse(JSON.parse(text));
  const attendeeId = event.mail.tags[ATTENDEE_TAG]?.[0];
  if (attendeeId === undefined || !z.uuid().safeParse(attendeeId).success) {
    return null;
  }
  const report = (
    status: EmailDeliveryStatus,
    at: string,
    reason: EmailBounceReason | null = null,
  ): DeliveryReport => ({ attendeeId, status, reason, at: new Date(at) });
  switch (event.eventType) {
    case "Delivery":
      return event.delivery === undefined
        ? null
        : report("DELIVERED", event.delivery.timestamp);
    case "DeliveryDelay":
      return event.deliveryDelay === undefined
        ? null
        : report("DELAYED", event.deliveryDelay.timestamp);
    case "Bounce":
      return event.bounce === undefined
        ? null
        : report(
            "BOUNCED",
            event.bounce.timestamp,
            bounceReason(event.bounce.bounceType, event.bounce.bounceSubType),
          );
    case "Complaint":
      return event.complaint === undefined
        ? null
        : report("COMPLAINED", event.complaint.timestamp);
    // SES refused to send it (a virus) or could not build it.
    case "Reject":
    case "Rendering Failure":
      return report("NOT_SENT", event.mail.timestamp);
    default:
      return null;
  }
}

/** SES's bounce type and subtype, as something an organiser can act on. */
export function bounceReason(type: string, subType: string): EmailBounceReason {
  if (type === "Permanent") {
    switch (subType) {
      case "NoEmail":
        return "NO_SUCH_ADDRESS";
      case "Suppressed":
      case "OnAccountSuppressionList":
        return "SUPPRESSED";
      case "UnsubscribedRecipient":
        return "UNSUBSCRIBED";
      default:
        return "REFUSED";
    }
  }
  if (type === "Transient") {
    switch (subType) {
      case "MailboxFull":
        return "MAILBOX_FULL";
      case "MessageTooLarge":
        return "TOO_LARGE";
      case "ContentRejected":
      case "AttachmentRejected":
        return "REJECTED_AS_UNWANTED";
      default:
        return "REFUSED";
    }
  }
  return "REFUSED";
}
