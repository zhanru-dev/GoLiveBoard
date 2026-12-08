import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { DomainError } from "../shared/domain/domain-error.js";

/** Methods that only read; everything else changes state. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const WITHOUT_ORIGIN = "goliveboard:withoutOrigin";

/**
 * The route is not for browsers: its caller sends no cookie and no Origin,
 * and proves itself by a signature the route checks (SNS's, FR-AD-7). A
 * forged cross-site request carries no such proof, so this guard has
 * nothing to add there.
 */
export const WithoutOrigin = () => SetMetadata(WITHOUT_ORIGIN, true);

/**
 * Cross-site request forgery protection, alongside SameSite cookies
 * (docs/02, section 7.1): browsers always send an Origin header with
 * state-changing requests, and another site cannot fake ours.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) {
      return true;
    }
    if (
      this.reflector.getAllAndOverride<boolean>(WITHOUT_ORIGIN, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }
    if (request.headers.origin !== this.config.app.origin) {
      throw new DomainError("ORIGIN_FORBIDDEN");
    }
    return true;
  }
}
