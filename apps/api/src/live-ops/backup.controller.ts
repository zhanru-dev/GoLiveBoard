import { Body, Controller, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { type BackupState, PutBackupRequest } from "@goliveboard/contracts";

import { type Actor, CurrentActor, RequireRole } from "../auth/actor.js";
import { BackupService } from "./backup.service.js";

/** The operations room's switch between the main and the backup stream (FR-ST-5). */
@Controller("events/:eventId/backup")
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Put()
  @RequireRole("MANAGER")
  put(
    @CurrentActor() actor: Actor,
    @Param("eventId", ParseUUIDPipe) eventId: string,
    @Body({ schema: PutBackupRequest }) body: PutBackupRequest,
  ): Promise<BackupState> {
    return this.backup.set(actor, eventId, body.onBackup);
  }
}
