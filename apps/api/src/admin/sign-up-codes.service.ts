import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from "@nestjs/common";
import type {
  CreatedSignUpCode,
  CreateSignUpCodeRequest,
  SignUpCodeList,
  SignUpCodeView,
} from "@goliveboard/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import type { Actor } from "../auth/actor.js";
import { signUpCodeStatus } from "../auth/sign-up-code.queries.js";
import {
  digestSignUpCode,
  generateSignUpCode,
  normaliseSignUpCode,
} from "../auth/sign-up-codes.js";
import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import { isUniqueViolation } from "../database/errors.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const CODE_SELECT = {
  id: true,
  label: true,
  maxUses: true,
  expiresAt: true,
  createdAt: true,
  createdById: true,
  withdrawnAt: true,
  email: true,
  uses: {
    select: { usedAt: true, user: { select: { name: true, email: true } } },
    orderBy: { usedAt: "asc" },
  },
} as const;

/**
 * Invite codes, as the platform admin manages them (FR-ADM-1): made here,
 * shown once, withdrawn at once. Only digests are stored.
 */
@Injectable()
export class SignUpCodesService implements OnApplicationBootstrap {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @InjectPinoLogger(SignUpCodesService.name)
    private readonly logger: PinoLogger,
  ) {}

  /**
   * Brings in the codes of the old SIGN_UP_CODES parameter, each label
   * once: a code withdrawn since does not come back, and several API
   * processes starting at once import each code once.
   */
  async onApplicationBootstrap(): Promise<void> {
    const legacy = this.config.signUp.legacyCodes ?? [];
    for (const { label, sha256 } of legacy) {
      const imported = await this.prisma.$executeRaw`
        INSERT INTO sign_up_codes (label, digest, created_at)
        VALUES (${label}, ${sha256}, ${this.clock.now()})
        ON CONFLICT DO NOTHING`;
      if (imported > 0) {
        this.logger.info({ signUpCode: label }, "Invite code imported");
      }
    }
  }

  async list(): Promise<SignUpCodeList> {
    const codes = await this.prisma.signUpCode.findMany({
      select: CODE_SELECT,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const now = this.clock.now();
    return {
      required: this.config.signUp.required,
      items: codes.map((code) => view(code, now)),
    };
  }

  /** @throws DomainError VALIDATION_FAILED when the label is taken */
  async create(
    actor: Actor,
    input: CreateSignUpCodeRequest,
  ): Promise<CreatedSignUpCode> {
    const code = generateSignUpCode();
    const now = this.clock.now();
    try {
      const created = await this.prisma.signUpCode.create({
        data: {
          label: input.label,
          digest: new Uint8Array(digestSignUpCode(normaliseSignUpCode(code))),
          maxUses: input.maxUses,
          expiresAt:
            input.validDays === null
              ? null
              : new Date(now.getTime() + input.validDays * DAY_MS),
          createdById: actor.userId,
          createdAt: now,
        },
        select: CODE_SELECT,
      });
      this.logger.info({ signUpCode: input.label }, "Invite code made");
      return { code, signUpCode: view(created, now) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError("VALIDATION_FAILED", {
          errors: [
            {
              path: "label",
              code: "custom",
              message: "That label is already in use. Choose another.",
            },
          ],
        });
      }
      throw error;
    }
  }

  /**
   * Stops a code at once. Accounts made with it stay. Waits for a sign-up
   * that holds the code's row, so none slips in after the withdrawal.
   *
   * @throws DomainError NOT_FOUND
   */
  async withdraw(codeId: string): Promise<SignUpCodeView> {
    const now = this.clock.now();
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM sign_up_codes WHERE id = ${codeId}::uuid FOR UPDATE`;
      if (locked.length === 0) {
        throw new DomainError("NOT_FOUND");
      }
      // Withdrawn twice, it keeps the first time.
      await tx.signUpCode.updateMany({
        where: { id: codeId, withdrawnAt: null },
        data: { withdrawnAt: now },
      });
      const code = await tx.signUpCode.findUniqueOrThrow({
        where: { id: codeId },
        select: CODE_SELECT,
      });
      this.logger.info({ signUpCode: code.label }, "Invite code withdrawn");
      return view(code, now);
    });
  }
}

interface CodeRow {
  readonly id: string;
  readonly label: string;
  readonly maxUses: number | null;
  readonly expiresAt: Date | null;
  readonly createdAt: Date;
  readonly createdById: string | null;
  readonly withdrawnAt: Date | null;
  readonly email: string | null;
  readonly uses: readonly {
    readonly usedAt: Date;
    readonly user: { readonly name: string; readonly email: string };
  }[];
}

function view(code: CodeRow, now: Date): SignUpCodeView {
  return {
    id: code.id,
    label: code.label,
    maxUses: code.maxUses,
    expiresAt: code.expiresAt?.toISOString() ?? null,
    createdAt: code.createdAt.toISOString(),
    withdrawnAt: code.withdrawnAt?.toISOString() ?? null,
    imported: code.createdById === null,
    email: code.email,
    status: signUpCodeStatus(
      {
        max_uses: code.maxUses,
        expires_at: code.expiresAt,
        withdrawn_at: code.withdrawnAt,
        used: code.uses.length,
      },
      now,
    ),
    uses: code.uses.map((use) => ({
      name: use.user.name,
      email: use.user.email,
      usedAt: use.usedAt.toISOString(),
    })),
  };
}
