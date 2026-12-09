import type { EmailBounceReason } from "@goliveboard/contracts";
import { describe, expect, it } from "vitest";

import { deliveryWords } from "./email-delivery";

const AT = "2026-12-08T21:00:00.000Z";

describe("deliveryWords", () => {
  it.each([
    ["SENT", "Email sent"],
    [
      "DELIVERED",
      "Email delivered to their mail server. Cannot find it? Ask them to look in their junk folder.",
    ],
    [
      "DELAYED",
      "Email delayed: their mail server has not taken it yet, and it is being tried again",
    ],
    ["COMPLAINED", "They marked our email as spam, so no more is sent to them"],
    ["NOT_SENT", "Email not sent: our mail service refused it"],
  ] as const)("says %s as %j", (status, words) => {
    expect(deliveryWords({ status, at: AT, reason: null })).toBe(words);
  });

  it.each([
    ["NO_SUCH_ADDRESS", "the address does not exist"],
    ["MAILBOX_FULL", "their mailbox is full"],
    ["REJECTED_AS_UNWANTED", "their mail server took it for unwanted mail"],
    ["TOO_LARGE", "it was too large for their mail server"],
    ["UNSUBSCRIBED", "they unsubscribed"],
    ["REFUSED", "their mail server refused it"],
  ] satisfies [EmailBounceReason, string][])(
    "says why it bounced: %s",
    (reason, why) => {
      expect(deliveryWords({ status: "BOUNCED", at: AT, reason })).toBe(
        `Email bounced: ${why}. Ask them to register with another address.`,
      );
    },
  );
});
