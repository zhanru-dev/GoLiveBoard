import { Controller, HttpCode, Inject, Post, Req } from "@nestjs/common";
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
   * Elsewhere `404`, as if it did not exist.
   */
  @Post("reset")
  @RequireRole("MANAGER")
  @HttpCode(204)
  async reset(
    @CurrentActor() actor: Actor,
    @Req() request: Request,
  ): Promise<void> {
    if (!this.config.demo.enabled || !isDemoWorkspace(actor.workspaceId)) {
      throw new DomainError("NOT_FOUND");
    }
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.demoResetsPerIp,
      request.ip ?? "unknown",
    );
    await this.rateLimiter.consumeOrThrow(
      RATE_LIMITS.demoResetsPerWorkspace,
      actor.workspaceId,
    );
    await this.seeder.reset();
  }
}
