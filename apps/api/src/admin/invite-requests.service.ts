import { Inject, Injectable } from "@nestjs/common";
import type {
  InviteRequestInput,
  InviteRequestList,
  InviteRequestView,
} from "@goliveboard/contracts";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

import type { Actor } from "../auth/actor.js";
import {
  digestSignUpCode,
  generateSignUpCode,
  normaliseSignUpCode,
} from "../auth/sign-up-codes.js";
import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { Mailer, mailDeliveryError, type MailMessage } from "../mail/mailer.js";
import { RATE_LIMITS, RateLimiter } from "../rate-limit/rate-limiter.js";
import { CLOCK, type Clock } from "../shared/clock.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { inviteApprovedEmail, inviteRequestedEmail } from "./emails.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a code made for a request works (FR-ADM-2). */
export const REQUEST_CODE_DAYS = 14;

const REQUEST_SELECT = {
  id: true,
  name: true,
  email: true,
  reason: true,
  status: true,
  createdAt: true,
  decidedAt: true,
} as const;

/** The label of a code made for a request: no personal data in it. */
function requestLabel(): string {
  return `request-${normaliseSignUpCode(generateSignUpCode()).slice(0, 8).toLowerCase()}`;
}

/**
 * Requests for an invite code from the sign-up page (FR-ADM-2): anyone may
 * ask; the platform admin is emailed, and approves (a code for that
 * address is emailed to it) or declines.
 */
@Injectable()
export class InviteRequestsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly mailer: Mailer,
    private readonly rateLimiter: RateLimiter,
    @InjectPinoLogger(InviteRequestsService.name)
    private readonly logger: PinoLogger,
  ) {}

  /**
   * Records a request and tells the admin. The caller answers `202` with
   * the same body whatever happened: a robot (the hidden field filled), an
   * address that asked too often, or one with a request already waiting is
   * quietly ignored.
   */
  async request(input: InviteRequestInput, ip: string): Promise<void> {
    await this.rateLimiter.consumeOrThrow(RATE_LIMITS.inviteRequestsPerIp, ip);
    if (input.website !== "" || !this.config.signUp.required) {
      return;
    }
    if (
      !(await this.rateLimiter.consume(
        RATE_LIMITS.inviteRequestsPerEmail,
        input.email.toLowerCase(),
      ))
    ) {
      return;
    }
    const recorded = await this.prisma.$executeRaw`
      INSERT INTO invite_requests (name, email, reason, created_at)
      VALUES (${input.name}, ${input.email}, ${input.reason}, ${this.clock.now()})
      ON CONFLICT (email) WHERE status = 'PENDING' DO NOTHING`;
    const admin = this.config.platformAdmin.email;
    if (recorded > 0 && admin !== undefined) {
      this.send(inviteRequestedEmail(admin, input, this.config.app.origin));
    }
  }

  async list(): Promise<InviteRequestList> {
    const [waiting, answered] = await Promise.all([
      this.prisma.inviteRequest.findMany({
        where: { status: "PENDING" },
        select: REQUEST_SELECT,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      this.prisma.inviteRequest.findMany({
        where: { status: { not: "PENDING" } },
        select: REQUEST_SELECT,
        orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
        take: 50,
      }),
    ]);
    return { items: [...waiting, ...answered].map(view) };
  }

  /**
   * Makes a code for the request's address, used once within 14 days, and
   * emails it. The code is not shown to the admin.
   *
   * @throws DomainError NOT_FOUND, INVITE_REQUEST_ANSWERED
   */
  async approve(actor: Actor, requestId: string): Promise<InviteRequestView> {
    const code = generateSignUpCode();
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + REQUEST_CODE_DAYS * DAY_MS);
    const request = await this.prisma.$transaction(async (tx) => {
      const waiting = await this.lockWaiting(tx, requestId);
      const made = await tx.signUpCode.create({
        data: {
          label: requestLabel(),
          digest: new Uint8Array(digestSignUpCode(normaliseSignUpCode(code))),
          maxUses: 1,
          expiresAt,
          email: waiting.email,
          createdById: actor.userId,
          createdAt: now,
        },
        select: { id: true },
      });
      return tx.inviteRequest.update({
        where: { id: requestId },
        data: { status: "APPROVED", decidedAt: now, codeId: made.id },
        select: REQUEST_SELECT,
      });
    });
    this.send(
      inviteApprovedEmail(
        request.email,
        request.name,
        code,
        expiresAt,
        this.config.app.origin,
      ),
    );
    return view(request);
  }

  /** @throws DomainError NOT_FOUND, INVITE_REQUEST_ANSWERED */
  async decline(requestId: string): Promise<InviteRequestView> {
    const now = this.clock.now();
    return this.prisma.$transaction(async (tx) => {
      await this.lockWaiting(tx, requestId);
      return view(
        await tx.inviteRequest.update({
          where: { id: requestId },
          data: { status: "DECLINED", decidedAt: now },
          select: REQUEST_SELECT,
        }),
      );
    });
  }

  /** The request, still waiting, locked so one answer wins. */
  private async lockWaiting(
    tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0],
    requestId: string,
  ): Promise<{ email: string; status: string }> {
    const [row] = await tx.$queryRaw<{ email: string; status: string }[]>`
      SELECT email::text AS email, status::text AS status
      FROM invite_requests WHERE id = ${requestId}::uuid
      FOR UPDATE`;
    if (row === undefined) {
      throw new DomainError("NOT_FOUND");
    }
    if (row.status !== "PENDING") {
      throw new DomainError("INVITE_REQUEST_ANSWERED");
    }
    return row;
  }

  /** In the background: an answer never waits for the mail server. */
  private send(message: MailMessage): void {
    this.mailer.send(message).catch((error: unknown) => {
      this.logger.error(
        { err: mailDeliveryError(error) },
        "Could not send an invite request email",
      );
    });
  }
}

function view(request: {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly reason: string;
  readonly status: InviteRequestView["status"];
  readonly createdAt: Date;
  readonly decidedAt: Date | null;
}): InviteRequestView {
  return {
    ...request,
    createdAt: request.createdAt.toISOString(),
    decidedAt: request.decidedAt?.toISOString() ?? null,
  };
}
