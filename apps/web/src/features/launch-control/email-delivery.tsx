import type {
  EmailBounceReason,
  EmailDelivery,
  EmailDeliveryStatus,
} from "@goliveboard/contracts";
import { cn } from "cn";

/** Why an email bounced, as the organiser can act on it. */
const REASONS: Readonly<Record<EmailBounceReason, string>> = {
  NO_SUCH_ADDRESS: "the address does not exist",
  SUPPRESSED:
    "an earlier email to this address bounced or was marked as spam, so none is sent now",
  MAILBOX_FULL: "their mailbox is full",
  REJECTED_AS_UNWANTED: "their mail server took it for unwanted mail",
  TOO_LARGE: "it was too large for their mail server",
  UNSUBSCRIBED: "they unsubscribed",
  REFUSED: "their mail server refused it",
};

const TONES: Readonly<Record<EmailDeliveryStatus, string>> = {
  SENT: "text-muted-foreground",
  DELIVERED: "text-success",
  DELAYED: "text-warning",
  BOUNCED: "text-danger",
  COMPLAINED: "text-danger",
  NOT_SENT: "text-danger",
};

/** The latest email to an attendee, in words (FR-AD-7). */
export function deliveryWords({ status, reason }: EmailDelivery): string {
  switch (status) {
    case "SENT":
      return "Email sent";
    case "DELIVERED":
      return "Email delivered to their mail server. Cannot find it? Ask them to look in their junk folder.";
    case "DELAYED":
      return "Email delayed: their mail server has not taken it yet, and it is being tried again";
    case "BOUNCED":
      return `Email bounced: ${REASONS[reason ?? "REFUSED"]}. Ask them to register with another address.`;
    case "COMPLAINED":
      return "They marked our email as spam, so no more is sent to them";
    case "NOT_SENT":
      return "Email not sent: our mail service refused it";
    default:
      return status satisfies never;
  }
}

/**
 * Under an attendee's address: whether the latest email to them arrived
 * (the owner's newcomer test, December 2026: an attendee at a school address
 * never got the confirmation, and nothing said so).
 */
export function EmailDeliveryNote({
  delivery,
}: Readonly<{ delivery: EmailDelivery | null }>) {
  if (delivery === null) {
    return null;
  }
  return (
    <span className={cn("block text-xs", TONES[delivery.status])}>
      {deliveryWords(delivery)}
    </span>
  );
}
