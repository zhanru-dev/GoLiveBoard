import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { RealtimeSignalsModule } from "../live/realtime-signals.js";
import { BackupController } from "./backup.controller.js";
import { BackupService } from "./backup.service.js";
import { HoldController } from "./hold.controller.js";
import { HoldService } from "./hold.service.js";
import { LiveOpsController } from "./live-ops.controller.js";
import { LiveOpsService } from "./live-ops.service.js";
import { LiveOpsStreams, LiveOpsTiming } from "./live-ops-streams.js";

/**
 * The operations room: a snapshot and server-sent events (FR-RN-7), and the
 * holding slate's switch (FR-RN-9).
 */
@Module({
  imports: [DatabaseModule, AuthModule, RealtimeSignalsModule],
  controllers: [LiveOpsController, HoldController, BackupController],
  providers: [
    LiveOpsService,
    LiveOpsStreams,
    LiveOpsTiming,
    HoldService,
    BackupService,
  ],
})
export class LiveOpsModule {}
