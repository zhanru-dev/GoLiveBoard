import { Inject, Injectable } from "@nestjs/common";
import type { Me } from "@goliveboard/contracts";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { RealtimeSignals } from "../live/realtime-signals.js";
import { DomainError } from "../shared/domain/domain-error.js";
import type { Actor } from "./actor.js";
import { isPlatformAdmin } from "./platform-admin.js";

@Injectable()
export class MeService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly signals: RealtimeSignals,
  ) {}

  async describe(actor: Actor): Promise<Me> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      include: {
        memberships: {
          include: { workspace: { select: { name: true, isDemo: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    const memberships = user.memberships.map((membership) => ({
      workspaceId: membership.workspaceId,
      workspaceName: membership.workspace.name,
      role: membership.role,
      isDemo: membership.workspace.isDemo,
    }));
    const activeWorkspace = memberships.find(
      (membership) => membership.workspaceId === actor.workspaceId,
    );
    if (activeWorkspace === undefined) {
      // SessionGuard has just confirmed this membership.
      throw new Error("Active workspace membership disappeared");
    }
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        twoStep: user.totpEnabledAt !== null,
      },
      activeWorkspace,
      memberships,
      platformAdmin: isPlatformAdmin(this.config, user.email),
    };
  }

  /**
   * Points the session at another workspace the user belongs to. A workspace
   * the user is not a member of is reported as not found, never as forbidden,
   * so its existence is not revealed.
   */
  async switchWorkspace(actor: Actor, workspaceId: string): Promise<Me> {
    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: actor.userId } },
      select: { id: true },
    });
    if (membership === null) {
      throw new DomainError("NOT_FOUND");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: actor.sessionId },
        data: { activeWorkspaceId: workspaceId },
      });
      // Its live connections to the other workspace's events end.
      await this.signals.recheck(tx, "session", [actor.sessionId]);
    });
    return this.describe({ ...actor, workspaceId });
  }
}
