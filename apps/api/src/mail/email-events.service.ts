import { createPublicKey, verify } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { deliveryReport } from "./domain/ses-event.js";
import {
  eventsTopicArn,
  isSigningCertUrl,
  isSnsUrl,
  SnsMessage,
  stringToSign,
} from "./domain/sns-message.js";
import { recordEmailStatus } from "./email-status.js";
import { SnsPeer } from "./sns-peer.js";

/**
 * Amazon SES's reports on each email, through SNS (FR-AD-7): delivered,
 * delayed, bounced or marked as spam. A message counts only when SNS signed
 * it and it comes from this deployment's own topic; anything else is
 * refused before it is read.
 */
@Injectable()
export class EmailEventsService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly peer: SnsPeer,
    @InjectPinoLogger(EmailEventsService.name)
    private readonly logger: PinoLogger,
  ) {}

  /**
   * Takes one SNS message, as posted.
   *
   * @throws DomainError `NOT_FOUND` where mail does not go through SES with a
   * configuration set, `VALIDATION_FAILED` for what is not an SNS message,
   * `FORBIDDEN` for a bad signature or another topic
   */
  async receive(body: string): Promise<void> {
    const mail = this.config.mail;
    if (mail.transport !== "ses" || mail.configurationSet === undefined) {
      throw new DomainError("NOT_FOUND");
    }
    const message = parse(body);
    const topic = eventsTopicArn(
      mail.region,
      await this.peer.accountId(),
      mail.configurationSet,
    );
    if (message.TopicArn !== topic) {
      throw new DomainError("FORBIDDEN", { detail: "Not this site's topic." });
    }
    await this.assertSigned(message, mail.region);
    switch (message.Type) {
      case "SubscriptionConfirmation":
        if (!isSnsUrl(message.SubscribeURL, mail.region)) {
          throw new DomainError("FORBIDDEN", { detail: "Not an SNS link." });
        }
        await this.peer.confirm(message.SubscribeURL);
        this.logger.info({ topic }, "Confirmed the SES event subscription");
        return;
      case "UnsubscribeConfirmation":
        return;
      case "Notification":
        await this.apply(message.Message);
        return;
      default:
        return message satisfies never;
    }
  }

  private async assertSigned(
    message: SnsMessage,
    region: string,
  ): Promise<void> {
    if (!isSigningCertUrl(message.SigningCertURL, region)) {
      throw new DomainError("FORBIDDEN", { detail: "Not an SNS certificate." });
    }
    const certificate = await this.peer.certificate(message.SigningCertURL);
    let signed: boolean;
    try {
      signed = verify(
        "sha256",
        Buffer.from(stringToSign(message), "utf8"),
        createPublicKey(certificate),
        Buffer.from(message.Signature, "base64"),
      );
    } catch {
      signed = false;
    }
    if (!signed) {
      throw new DomainError("FORBIDDEN", { detail: "Bad signature." });
    }
  }

  private async apply(text: string): Promise<void> {
    let report;
    try {
      report = deliveryReport(text);
    } catch {
      // Signed by SNS for our topic, yet not an SES event: nothing to keep,
      // and nothing SNS could fix by sending it again.
      this.logger.warn("An SES event that could not be read was ignored");
      return;
    }
    if (report === null) {
      return;
    }
    await recordEmailStatus(this.prisma, report);
  }
}

function parse(body: string): SnsMessage {
  try {
    return SnsMessage.parse(JSON.parse(body));
  } catch {
    throw new DomainError("VALIDATION_FAILED", {
      detail: "Not an SNS message.",
    });
  }
}
