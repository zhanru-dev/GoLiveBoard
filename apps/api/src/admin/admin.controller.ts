import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  type Accepted,
  CreatedSignUpCode,
  CreateSignUpCodeRequest,
  InviteRequestInput,
  type InviteRequestList,
  type InviteRequestView,
  type SignUpCodeList,
  type SignUpCodeView,
} from "@goliveboard/contracts";
import type { Request } from "express";

import { type Actor, CurrentActor, Public } from "../auth/actor.js";
import { InviteRequestsService } from "./invite-requests.service.js";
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

/** FR-ADM-2: the requests, for the platform admin; `404` to anyone else. */
@Controller("admin/invite-requests")
@UseGuards(PlatformAdminGuard)
export class AdminInviteRequestsController {
  constructor(private readonly requests: InviteRequestsService) {}

  @Get()
  list(): Promise<InviteRequestList> {
    return this.requests.list();
  }

  /** Emails the applicant a code for their address; not shown here. */
  @Post(":requestId/approve")
  @HttpCode(200)
  approve(
    @CurrentActor() actor: Actor,
    @Param("requestId", ParseUUIDPipe) requestId: string,
  ): Promise<InviteRequestView> {
    return this.requests.approve(actor, requestId);
  }

  @Post(":requestId/decline")
  @HttpCode(200)
  decline(
    @Param("requestId", ParseUUIDPipe) requestId: string,
  ): Promise<InviteRequestView> {
    return this.requests.decline(requestId);
  }
}

/**
 * FR-ADM-2: anyone may ask for an invite code. Always `202` with the same
 * body: nothing says whether a request was recorded.
 */
@Controller("auth/invite-requests")
export class InviteRequestsController {
  constructor(private readonly requests: InviteRequestsService) {}

  @Public()
  @Post()
  @HttpCode(202)
  async request(
    @Body({ schema: InviteRequestInput }) body: InviteRequestInput,
    @Req() request: Request,
  ): Promise<Accepted> {
    await this.requests.request(body, request.ip ?? "unknown");
    return { status: "accepted" };
  }
}
