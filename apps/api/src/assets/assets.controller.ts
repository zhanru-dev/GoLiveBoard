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
  type Asset,
  type AssetUpload,
  CreateHoldingSlateUploadRequest,
  type HoldingSlate,
} from "@goliveboard/contracts";

import { type Actor, CurrentActor, RequireRole } from "../auth/actor.js";
import { AssetsService } from "./assets.service.js";

@Controller()
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Post("events/:eventId/assets/holding-slate")
  @RequireRole("MANAGER")
  createUpload(
    @CurrentActor() actor: Actor,
    @Param("eventId", ParseUUIDPipe) eventId: string,
    @Body({ schema: CreateHoldingSlateUploadRequest })
    body: CreateHoldingSlateUploadRequest,
  ): Promise<AssetUpload> {
    return this.assets.createHoldingSlateUpload(actor, eventId, body);
  }

  @Get("events/:eventId/assets/holding-slate")
  async getHoldingSlate(
    @CurrentActor() actor: Actor,
    @Param("eventId", ParseUUIDPipe) eventId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<HoldingSlate | undefined> {
    const slate = await this.assets.findHoldingSlate(actor, eventId);
    if (slate === null) {
      // None uploaded yet: no content, not an error.
      response.status(204);
      return undefined;
    }
    return slate;
  }

  @Post("assets/:assetId/complete")
  @RequireRole("MANAGER")
  @HttpCode(200)
  complete(
    @CurrentActor() actor: Actor,
    @Param("assetId", ParseUUIDPipe) assetId: string,
  ): Promise<Asset> {
    return this.assets.complete(actor, assetId);
  }
}
