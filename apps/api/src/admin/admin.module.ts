import { Module } from "@nestjs/common";

import { DatabaseModule } from "../database/database.module.js";
import { MailModule } from "../mail/mail.module.js";
import { RateLimitModule } from "../rate-limit/rate-limit.module.js";
import {
  AdminController,
  AdminInviteRequestsController,
  InviteRequestsController,
} from "./admin.controller.js";
import { InviteRequestsService } from "./invite-requests.service.js";
import { PlatformAdminGuard } from "./platform-admin.js";
import { SignUpCodesService } from "./sign-up-codes.service.js";

/** Platform administration (FR-ADM-1): the deployment's admin only. */
@Module({
  imports: [DatabaseModule, MailModule, RateLimitModule],
  controllers: [
    AdminController,
    AdminInviteRequestsController,
    InviteRequestsController,
  ],
  providers: [PlatformAdminGuard, SignUpCodesService, InviteRequestsService],
})
export class AdminModule {}
