import { Inject, Injectable } from "@nestjs/common";
import type { ChangePasswordRequest } from "@goliveboard/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import { DEMO_EMAIL_DOMAIN } from "../demo/demo-accounts.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { Mailer, mailDeliveryError } from "../mail/mailer.js";
import { RATE_LIMITS, RateLimiter } from "../rate-limit/rate-limiter.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";
import type { Actor } from "./actor.js";
import { passwordChangedEmail } from "./emails.js";
import { PasswordHasher } from "./password-hasher.js";

/** Refused as a field error, so the form shows it beside the field. */
function wrong(path: "currentPassword" | "newPassword", message: string) {
  return new DomainError("VALIDATION_FAILED", {
    errors: [{ path, code: "custom", message }],
  });
}

const NOT_CURRENT = "That is not your current password.";

/**
 * FR-AUTH-6: change the password while signed in, given the current one.
 * Signs out every other session of the account and cancels any reset link
 * still out, as a reset does; this session stays signed in. The inbox is
 * told, in case it was not its owner.
 */
@Injectable()
export class PasswordChangeService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly mailer: Mailer,
    private readonly rateLimiter: RateLimiter,
    private readonly passwords: PasswordHasher,
    private readonly signals: RealtimeSignals,
    @InjectPinoLogger(PasswordChangeService.name)
    private readonly logger: PinoLogger,
  ) {}

  async change(actor: Actor, input: ChangePasswordRequest): Promise<void> {
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.passwordChangesPerUser,
      actor.userId,
    );
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { email: true, passwordHash: true },
    });
    if (user.email.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) {
      throw new DomainError("DEMO_RESTRICTED", {
        detail:
          "Everyone shares the demo's accounts, so their passwords cannot be changed.",
      });
    }
    if (
      !(await this.passwords.verify(user.passwordHash, input.currentPassword))
    ) {
      throw wrong("currentPassword", NOT_CURRENT);
    }
    if (input.newPassword === input.currentPassword) {
      throw wrong(
        "newPassword",
        "Choose a password other than the current one.",
      );
    }
    const passwordHash = await this.passwords.hash(input.newPassword);
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      // Only from the password just checked: of two changes at once, the
      // second finds it gone. Updating the row also waits for a sign-in
      // that is starting a session, so the sign-out below catches it.
      const { count } = await tx.user.updateMany({
        where: { id: actor.userId, passwordHash: user.passwordHash },
        data: { passwordHash },
      });
      if (count === 0) {
        throw wrong("currentPassword", NOT_CURRENT);
      }
      await tx.passwordResetToken.updateMany({
        where: { userId: actor.userId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.session.updateMany({
        where: {
          userId: actor.userId,
          revokedAt: null,
          id: { not: actor.sessionId },
        },
        data: { revokedAt: now },
      });
      await this.signals.recheck(tx, "user", [actor.userId]);
    });
    this.mailer
      .send(passwordChangedEmail(user.email, this.config.app.origin))
      .catch((error: unknown) => {
        this.logger.error(
          { err: mailDeliveryError(error) },
          "Sending the password changed email failed",
        );
      });
  }
}
