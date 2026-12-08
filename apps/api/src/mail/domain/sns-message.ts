import { z } from "zod";

/**
 * An Amazon SNS message posted to an HTTPS subscription (the SES event
 * stream, FR-AD-7). Only signature version 2 (SHA-256) is accepted: the
 * topic is created with it, and version 1 signs with SHA-1.
 */
export const SnsMessage = z.discriminatedUnion("Type", [
  z.object({
    Type: z.literal("Notification"),
    MessageId: z.string().min(1),
    TopicArn: z.string().min(1),
    Subject: z.string().optional(),
    Message: z.string(),
    Timestamp: z.string().min(1),
    SignatureVersion: z.literal("2"),
    Signature: z.string().min(1),
    SigningCertURL: z.string().min(1),
  }),
  z.object({
    Type: z.enum(["SubscriptionConfirmation", "UnsubscribeConfirmation"]),
    MessageId: z.string().min(1),
    Token: z.string().min(1),
    TopicArn: z.string().min(1),
    Message: z.string(),
    SubscribeURL: z.string().min(1),
    Timestamp: z.string().min(1),
    SignatureVersion: z.literal("2"),
    Signature: z.string().min(1),
    SigningCertURL: z.string().min(1),
  }),
]);
export type SnsMessage = z.infer<typeof SnsMessage>;

/**
 * The text SNS signed: the message's fields, each name then value on its own
 * line, in this order, leaving out a notification's absent subject.
 */
export function stringToSign(message: SnsMessage): string {
  const fields: [string, string | undefined][] =
    message.Type === "Notification"
      ? [
          ["Message", message.Message],
          ["MessageId", message.MessageId],
          ["Subject", message.Subject],
          ["Timestamp", message.Timestamp],
          ["TopicArn", message.TopicArn],
          ["Type", message.Type],
        ]
      : [
          ["Message", message.Message],
          ["MessageId", message.MessageId],
          ["SubscribeURL", message.SubscribeURL],
          ["Timestamp", message.Timestamp],
          ["Token", message.Token],
          ["TopicArn", message.TopicArn],
          ["Type", message.Type],
        ];
  return fields
    .filter((field): field is [string, string] => field[1] !== undefined)
    .map(([name, value]) => `${name}\n${value}\n`)
    .join("");
}

/**
 * Whether a URL from a message is SNS's own in this region: the signing
 * certificate and the subscription link are fetched only from there, so a
 * forged message cannot point the server anywhere else.
 */
export function isSnsUrl(url: string, region: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    parsed.hostname === `sns.${region}.amazonaws.com` &&
    parsed.port === "" &&
    parsed.username === "" &&
    parsed.password === ""
  );
}

/** Whether a signing certificate's URL is SNS's: a .pem file on its host. */
export function isSigningCertUrl(url: string, region: string): boolean {
  return isSnsUrl(url, region) && new URL(url).pathname.endsWith(".pem");
}

/**
 * The topic the SES event stream must come from: the configuration set's
 * name with `-events`, in this account and region (infra/terraform/modules/
 * email). Messages from any other topic, even validly signed by SNS for
 * someone else's account, are refused.
 */
export function eventsTopicArn(
  region: string,
  accountId: string,
  configurationSet: string,
): string {
  return `arn:aws:sns:${region}:${accountId}:${configurationSet}-events`;
}
