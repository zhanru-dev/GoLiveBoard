import { Module } from "@nestjs/common";

import { RateLimitModule } from "../rate-limit/rate-limit.module.js";
import { DemoController } from "./demo.controller.js";
import { DemoModule } from "./demo.module.js";

/** The demo's routes, in the API only (the worker resets it on schedule). */
@Module({
  imports: [DemoModule, RateLimitModule],
  controllers: [DemoController],
})
export class DemoApiModule {}
