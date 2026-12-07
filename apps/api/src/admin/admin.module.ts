import { Module } from "@nestjs/common";

import { DatabaseModule } from "../database/database.module.js";
import { AdminController } from "./admin.controller.js";
import { PlatformAdminGuard } from "./platform-admin.js";
import { SignUpCodesService } from "./sign-up-codes.service.js";

/** Platform administration (FR-ADM-1): the deployment's admin only. */
@Module({
  imports: [DatabaseModule],
  controllers: [AdminController],
  providers: [PlatformAdminGuard, SignUpCodesService],
})
export class AdminModule {}
