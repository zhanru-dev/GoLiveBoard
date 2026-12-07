import { Body, Controller, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { type HoldState, PutHoldRequest } from "@goliveboard/contracts";

import { type Actor, CurrentActor, RequireRole } from "../auth/actor.js";
import { HoldService } from "./hold.service.js";

/** The operations room's switch for the holding slate (FR-RN-9). */
@Controller("events/:eventId/hold")
export class HoldController {
  constructor(private readonly hold: HoldService) {}

  @Put()
  @RequireRole("MANAGER")
  put(
    @CurrentActor() actor: Actor,
    @Param("eventId", ParseUUIDPipe) eventId: string,
    @Body({ schema: PutHoldRequest }) body: PutHoldRequest,
  ): Promise<HoldState> {
    return this.hold.set(actor, eventId, body.onHold);
  }
}
