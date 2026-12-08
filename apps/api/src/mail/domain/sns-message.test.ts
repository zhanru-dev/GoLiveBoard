import { describe, expect, it } from "vitest";

import {
  eventsTopicArn,
  isSigningCertUrl,
  isSnsUrl,
  SnsMessage,
  stringToSign,
} from "./sns-message.js";

const SIGNED = {
  SignatureVersion: "2",
  Signature: "c2ln",
  SigningCertURL:
    "https://sns.eu-west-2.amazonaws.com/SimpleNotificationService-1.pem",
} as const;

describe("stringToSign", () => {
  it("lists a notification's fields in SNS's order, without an absent subject", () => {
    const fields = {
      Type: "Notification",
      MessageId: "m-1",
      TopicArn: "arn:aws:sns:eu-west-2:1:t",
      Message: '{"a":1}',
      Timestamp: "2026-12-08T21:00:00.000Z",
      ...SIGNED,
    };

    expect(stringToSign(SnsMessage.parse(fields))).toBe(
      'Message\n{"a":1}\nMessageId\nm-1\nTimestamp\n2026-12-08T21:00:00.000Z\nTopicArn\narn:aws:sns:eu-west-2:1:t\nType\nNotification\n',
    );
    expect(
      stringToSign(SnsMessage.parse({ ...fields, Subject: "S" })),
    ).toContain("MessageId\nm-1\nSubject\nS\nTimestamp\n");
  });

  it("signs a subscription confirmation's link and token too", () => {
    const message = SnsMessage.parse({
      Type: "SubscriptionConfirmation",
      MessageId: "m-2",
      Token: "tok",
      TopicArn: "arn:aws:sns:eu-west-2:1:t",
      Message: "Confirm",
      SubscribeURL: "https://sns.eu-west-2.amazonaws.com/?Action=x",
      Timestamp: "2026-12-08T21:00:00.000Z",
      ...SIGNED,
    });

    expect(stringToSign(message)).toBe(
      "Message\nConfirm\nMessageId\nm-2\nSubscribeURL\nhttps://sns.eu-west-2.amazonaws.com/?Action=x\nTimestamp\n2026-12-08T21:00:00.000Z\nToken\ntok\nTopicArn\narn:aws:sns:eu-west-2:1:t\nType\nSubscriptionConfirmation\n",
    );
  });

  it("accepts SHA-256 signatures only", () => {
    expect(
      SnsMessage.safeParse({
        Type: "Notification",
        MessageId: "m",
        TopicArn: "t",
        Message: "",
        Timestamp: "t",
        ...SIGNED,
        SignatureVersion: "1",
      }).success,
    ).toBe(false);
  });
});

describe("SNS's own links", () => {
  it.each([
    ["https://sns.eu-west-2.amazonaws.com/?Action=ConfirmSubscription", true],
    ["https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription", false],
    ["http://sns.eu-west-2.amazonaws.com/", false],
    ["https://sns.eu-west-2.amazonaws.com.evil.example/", false],
    ["https://sns.eu-west-2.amazonaws.com:8443/", false],
    ["https://user@sns.eu-west-2.amazonaws.com/", false],
    ["not a url", false],
  ])("%s is SNS's in eu-west-2: %s", (url, expected) => {
    expect(isSnsUrl(url, "eu-west-2")).toBe(expected);
  });

  it("takes signing certificates only as .pem files from there", () => {
    expect(isSigningCertUrl(SIGNED.SigningCertURL, "eu-west-2")).toBe(true);
    expect(
      isSigningCertUrl("https://sns.eu-west-2.amazonaws.com/x", "eu-west-2"),
    ).toBe(false);
  });
});

describe("eventsTopicArn", () => {
  it("names the configuration set's topic in this account and region", () => {
    expect(
      eventsTopicArn("eu-west-2", "123456789012", "goliveboard-demo"),
    ).toBe("arn:aws:sns:eu-west-2:123456789012:goliveboard-demo-events");
  });
});
