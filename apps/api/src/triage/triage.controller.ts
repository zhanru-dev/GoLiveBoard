import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import {
  TriageDecisionRequest,
  type TriageRun,
  type TriageRunStarted,
} from "@goliveboard/contracts";

import { type Actor, CurrentActor, RequireRole } from "../auth/actor.js";
import { TriageService } from "./triage.service.js";

/** AI question triage (docs/04 section 3.6): moderators, that is Managers. */
@Controller()
@RequireRole("MANAGER")
export class TriageController {
  constructor(private readonly triage: TriageService) {}

  @Post("events/:eventId/question-triage-runs")
  @HttpCode(202)
  start(
    @CurrentActor() actor: Actor,
    @Param("eventId", ParseUUIDPipe) eventId: string,
  ): Promise<TriageRunStarted> {
    return this.triage.start(actor, eventId);
  }

  @Get("events/:eventId/question-triage-runs/latest")
  async latest(
    @CurrentActor() actor: Actor,
    @Param("eventId", ParseUUIDPipe) eventId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TriageRun | undefined> {
    const run = await this.triage.latest(actor, eventId);
    if (run === null) {
      // Never triaged: no content, not an error.
      response.status(204);
      return undefined;
    }
    return run;
  }

  @Get("question-triage-runs/:runId")
  get(
    @CurrentActor() actor: Actor,
    @Param("runId", ParseUUIDPipe) runId: string,
  ): Promise<TriageRun> {
    return this.triage.get(actor, runId);
  }

  @Post("question-triage-runs/:runId/decision")
  @HttpCode(200)
  decide(
    @CurrentActor() actor: Actor,
    @Param("runId", ParseUUIDPipe) runId: string,
    @Body({ schema: TriageDecisionRequest }) body: TriageDecisionRequest,
  ): Promise<TriageRun> {
    return this.triage.decide(actor, runId, body);
  }
}
