import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from "@nestjs/common";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import type { RequestWithActor } from "../auth/actor.js";
import { isPlatformAdmin } from "../auth/platform-admin.js";
import { DomainError } from "../shared/domain/domain-error.js";

/**
 * Lets only the platform admin through, after SessionGuard has loaded the
 * actor. To anyone else the route does not exist: `404`, as for a page
 * that is not there, so nothing says an admin area exists.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { actor } = context.switchToHttp().getRequest<RequestWithActor>();
    const user =
      actor === undefined
        ? null
        : await this.prisma.user.findUnique({
            where: { id: actor.userId },
            select: { email: true },
          });
    if (user === null || !isPlatformAdmin(this.config, user.email)) {
      throw new DomainError("NOT_FOUND");
    }
    return true;
  }
}
