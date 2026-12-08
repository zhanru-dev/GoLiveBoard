import { Body, Controller, HttpCode, Post } from "@nestjs/common";

import { Public } from "../auth/actor.js";
import { WithoutOrigin } from "../auth/origin.guard.js";
import { EmailEventsService } from "./email-events.service.js";

/**
 * Where SNS posts Amazon SES's reports on each email (FR-AD-7). Not for
 * browsers: SNS sends no session and no Origin, and signs each message
 * instead, which the service checks. The body is read as text whatever its
 * content type (SNS says text/plain), by the parser configureApp mounts here.
 */
@Controller("email-events")
export class EmailEventsController {
  constructor(private readonly events: EmailEventsService) {}

  @Public()
  @WithoutOrigin()
  @Post()
  @HttpCode(204)
  async receive(@Body() body: unknown): Promise<void> {
    await this.events.receive(typeof body === "string" ? body : "");
  }
}
