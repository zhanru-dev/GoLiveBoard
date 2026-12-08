import { Module } from "@nestjs/common";

import { APP_CONFIG, type AppConfig } from "../config/app-config.js";
import { DatabaseModule } from "../database/database.module.js";
import { SafeHttpClient } from "../net/safe-http.js";
import { EmailEventsController } from "./email-events.controller.js";
import { EmailEventsService } from "./email-events.service.js";
import { AwsSnsPeer, SnsPeer } from "./sns-peer.js";

/** Amazon SES's reports on each email to an attendee (FR-AD-7). */
@Module({
  imports: [DatabaseModule],
  controllers: [EmailEventsController],
  providers: [
    EmailEventsService,
    {
      provide: SnsPeer,
      inject: [SafeHttpClient, APP_CONFIG],
      useFactory: (http: SafeHttpClient, config: AppConfig) =>
        AwsSnsPeer.create(
          http,
          config.mail.transport === "ses" ? config.mail.region : "eu-west-2",
        ),
    },
  ],
})
export class EmailEventsModule {}
