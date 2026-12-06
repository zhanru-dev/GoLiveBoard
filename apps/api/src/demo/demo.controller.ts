import type {
  DemoResetRequested,
  DemoResetStatus,
} from "@goliveboard/contracts";
import { Controller, Get, HttpCode, Inject, Post, Req } from "@nestjs/common";
import type { Request } from "express";

import { type Actor, CurrentActor, RequireRole } from "../auth/actor.js";
import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { RATE_LIMITS, RateLimiter } from "../rate-limit/rate-limiter.js";
import { DomainError } from "../shared/domain/domain-error.js";
import { DemoSeeder } from "./demo-seeder.js";
import { isDemoWorkspace } from "./demo-workspace.js";

/** The shared demo workspace, from inside it (FR-AUTH-5). */
@Controller("demo")
export class DemoController {
  constructor(
    private readonly seeder: DemoSeeder,
    private readonly rateLimiter: RateLimiter,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Puts the demo back as seeded, for a visitor who wants to start over
   * (independent review, December 2026: one visitor taking the guided event
   * live left the next unable to prepare it until the nightly reset). It is
   * shared, so the reset is everyone's: the guide says so before it asks.
   * Only records the request (`202`): the worker carries it out.
   */
  @Post("reset")
  @RequireRole("MANAGER")
  @HttpCode(202)
  async reset(
    @CurrentActor() actor: Actor,
    @Req() request: Request,
  ): Promise<DemoResetRequested> {
    this.assertDemo(actor);
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.demoResetsPerIp,
      request.ip ?? "unknown",
    );
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.demoResetsPerWorkspace,
      actor.workspaceId,
    );
    // The worker resets it (the owner's walkthrough, December 2026: run in
    // the request, a reset under load hit the database's query timeout, and
    // the visitor saw only an error).
    const requestedAt = await this.seeder.requestReset();
    return { requestedAt: requestedAt.toISOString() };
  }

  /**
   * When the demo last finished starting again: the visitor who asked waits
   * for a time at or after their request.
   */
  @Get("reset")
  async resetStatus(@CurrentActor() actor: Actor): Promise<DemoResetStatus> {
    this.assertDemo(actor);
    const resetAt = await this.seeder.lastResetAt();
    return { resetAt: resetAt === null ? null : resetAt.toISOString() };
  }

  /** Elsewhere `404`, as if the routes did not exist. */
  private assertDemo(actor: Actor): void {
    if (!this.config.demo.enabled || !isDemoWorkspace(actor.workspaceId)) {
      throw new DomainError("NOT_FOUND");
    }
  }
}
