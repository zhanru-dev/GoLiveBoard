import { createHash, randomInt } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import type {
  TwoStepEnabled,
  TwoStepRequest,
  TwoStepSetup,
} from "@goliveboard/contracts";
import QRCode from "qrcode";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import { DEMO_EMAIL_DOMAIN } from "../demo/demo-accounts.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { RATE_LIMITS, RateLimiter } from "../rate-limit/rate-limiter.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { SecretBox } from "../webhooks/secret-box.js";
import type { Actor } from "./actor.js";
import { PasswordHasher } from "./password-hasher.js";
import {
  base32,
  matchingStep,
  newTotpSecret,
  otpauthUri,
  totpKey,
} from "./totp.js";

const RECOVERY_CODES = 10;
const CROCKFORD = "0123456789abcdefghjkmnpqrstvwxyz";

/** A recovery code: 10 characters in two groups (50 bits), lower case. */
export function newRecoveryCode(): string {
  let text = "";
  for (let character = 0; character < 10; character += 1) {
    text += CROCKFORD.charAt(randomInt(CROCKFORD.length));
  }
  return `${text.slice(0, 5)}-${text.slice(5)}`;
}

/** How a recovery code is stored: its digest, however it was typed. */
export function recoveryDigest(code: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    createHash("sha256")
      .update(code.toLowerCase().replace(/[\s-]/g, ""), "utf8")
      .digest(),
  );
}

/** Refused as a field error, so the form shows it beside the field. */
function wrong(path: "password" | "code", message: string) {
  return new DomainError("VALIDATION_FAILED", {
    errors: [{ path, code: "custom", message }],
  });
}

const NOT_THE_PASSWORD = "That is not your password.";
const NOT_THE_CODE =
  "That code is not right. Check that the time on your phone is set automatically.";

/** The two-step columns of a user, as sign-in reads them. */
export interface TwoStepUser {
  readonly id: string;
  readonly totpSecret: Uint8Array | null;
  readonly totpKeyId: string | null;
  readonly totpLastStep: bigint | null;
}

/**
 * Two-step verification (FR-AUTH-7): an authenticator app's code, or one
 * of ten one-time recovery codes, after the password at sign-in. Any
 * account may turn it on; the platform admin is asked to.
 */
@Injectable()
export class TwoStepService {
  private readonly box: SecretBox;

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly passwords: PasswordHasher,
    private readonly rateLimiter: RateLimiter,
  ) {
    this.box = new SecretBox(
      totpKey(config.auth.jwtSecret),
      config.auth.jwtPreviousSecret === undefined
        ? undefined
        : totpKey(config.auth.jwtPreviousSecret),
    );
  }

  /**
   * A new secret, kept until it is confirmed with a code from the app.
   * Starting again replaces one not yet confirmed.
   */
  async setup(actor: Actor): Promise<TwoStepSetup> {
    const user = await this.account(actor);
    if (user.totpEnabledAt !== null) {
      throw new DomainError("TWO_STEP_ALREADY_ON");
    }
    const secret = newTotpSecret();
    const sealed = this.box.seal(secret.toString("base64"));
    await this.prisma.user.update({
      where: { id: actor.userId },
      data: {
        totpSecret: new Uint8Array(sealed.ciphertext),
        totpKeyId: sealed.keyId,
        totpLastStep: null,
      },
    });
    const uri = otpauthUri(secret, user.email);
    return {
      qrCode: await QRCode.toDataURL(uri, { margin: 1, width: 240 }),
      secret: base32(secret).replace(/(.{4})(?!$)/g, "$1 "),
    };
  }

  /**
   * Turns it on, once the app's code matches; ten recovery codes come
   * back, this once.
   *
   * @throws DomainError TWO_STEP_NOT_STARTED, TWO_STEP_ALREADY_ON
   */
  async confirm(actor: Actor, input: TwoStepRequest): Promise<TwoStepEnabled> {
    const user = await this.checkedAccount(actor, input.password);
    if (user.totpEnabledAt !== null) {
      throw new DomainError("TWO_STEP_ALREADY_ON");
    }
    if (user.totpSecret === null || user.totpKeyId === null) {
      throw new DomainError("TWO_STEP_NOT_STARTED");
    }
    const step = matchingStep(
      this.secretOf(user.totpSecret, user.totpKeyId),
      input.code,
      this.clock.now(),
      null,
    );
    if (step === undefined) {
      throw wrong("code", NOT_THE_CODE);
    }
    const codes = Array.from({ length: RECOVERY_CODES }, () =>
      newRecoveryCode(),
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: actor.userId },
        data: { totpEnabledAt: this.clock.now(), totpLastStep: BigInt(step) },
      });
      await tx.recoveryCode.deleteMany({ where: { userId: actor.userId } });
      await tx.recoveryCode.createMany({
        data: codes.map((code) => ({
          userId: actor.userId,
          digest: recoveryDigest(code),
        })),
      });
    });
    return { recoveryCodes: codes };
  }

  /** Turns it off, with the password and a code (or a recovery code). */
  async disable(actor: Actor, input: TwoStepRequest): Promise<void> {
    const user = await this.checkedAccount(actor, input.password);
    if (user.totpEnabledAt === null) {
      return;
    }
    if (!(await this.verify(user, input.code))) {
      throw wrong("code", NOT_THE_CODE);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: actor.userId },
        data: {
          totpSecret: null,
          totpKeyId: null,
          totpEnabledAt: null,
          totpLastStep: null,
        },
      });
      await tx.recoveryCode.deleteMany({ where: { userId: actor.userId } });
    });
  }

  /**
   * Whether a code holds for this account: the app's, used once (the step
   * is recorded only if no later one was), or an unused recovery code,
   * then used up. A secret sealed with the previous key is sealed again.
   */
  async verify(user: TwoStepUser, code: string): Promise<boolean> {
    if (user.totpSecret === null || user.totpKeyId === null) {
      return false;
    }
    const secret = this.secretOf(user.totpSecret, user.totpKeyId);
    const lastStep =
      user.totpLastStep === null ? null : Number(user.totpLastStep);
    const step = matchingStep(secret, code, this.clock.now(), lastStep);
    if (step !== undefined) {
      const { count } = await this.prisma.user.updateMany({
        where: {
          id: user.id,
          OR: [{ totpLastStep: null }, { totpLastStep: { lt: BigInt(step) } }],
        },
        data: { totpLastStep: BigInt(step) },
      });
      if (count === 0) {
        return false;
      }
      if (user.totpKeyId !== this.box.currentKeyId) {
        const sealed = this.box.seal(secret.toString("base64"));
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            totpSecret: new Uint8Array(sealed.ciphertext),
            totpKeyId: sealed.keyId,
          },
        });
      }
      return true;
    }
    const { count } = await this.prisma.recoveryCode.updateMany({
      where: { userId: user.id, digest: recoveryDigest(code), usedAt: null },
      data: { usedAt: this.clock.now() },
    });
    return count > 0;
  }

  private secretOf(sealed: Uint8Array, keyId: string): Buffer {
    return Buffer.from(
      this.box.open({ ciphertext: Buffer.from(sealed), keyId }),
      "base64",
    );
  }

  private async account(actor: Actor) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        totpSecret: true,
        totpKeyId: true,
        totpEnabledAt: true,
        totpLastStep: true,
      },
    });
    if (user.email.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) {
      throw new DomainError("DEMO_RESTRICTED", {
        detail:
          "Everyone shares the demo's accounts, so they cannot have two-step verification.",
      });
    }
    return user;
  }

  /** The account, once the password is right; attempts are limited. */
  private async checkedAccount(actor: Actor, password: string) {
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.passwordChangesPerUser,
      actor.userId,
    );
    const user = await this.account(actor);
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      throw wrong("password", NOT_THE_PASSWORD);
    }
    return user;
  }
}
