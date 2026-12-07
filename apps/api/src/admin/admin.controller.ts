import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  CreatedSignUpCode,
  CreateSignUpCodeRequest,
  type SignUpCodeList,
  type SignUpCodeView,
} from "@goliveboard/contracts";

import { type Actor, CurrentActor } from "../auth/actor.js";
import { PlatformAdminGuard } from "./platform-admin.js";
import { SignUpCodesService } from "./sign-up-codes.service.js";

/** FR-ADM-1: the platform admin's invite codes; `404` to anyone else. */
@Controller("admin/sign-up-codes")
@UseGuards(PlatformAdminGuard)
export class AdminController {
  constructor(private readonly codes: SignUpCodesService) {}

  @Get()
  list(): Promise<SignUpCodeList> {
    return this.codes.list();
  }

  /** The code is in this response only; the server keeps its digest. */
  @Post()
  @HttpCode(201)
  create(
    @CurrentActor() actor: Actor,
    @Body({ schema: CreateSignUpCodeRequest }) body: CreateSignUpCodeRequest,
  ): Promise<CreatedSignUpCode> {
    return this.codes.create(actor, body);
  }

  @Post(":codeId/withdraw")
  @HttpCode(200)
  withdraw(
    @Param("codeId", ParseUUIDPipe) codeId: string,
  ): Promise<SignUpCodeView> {
    return this.codes.withdraw(codeId);
  }
}
