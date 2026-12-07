import { NestFactory } from "@nestjs/core";

import { turnOffTwoStep } from "../auth/two-step.queries.js";
import { ConfigError, loadConfig } from "../config/app-config.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { WorkerModule } from "../worker/worker.module.js";

/**
 * `node dist/admin/turn-off-two-step.js <email>`: turns two-step
 * verification off for one account whose owner lost both the app and the
 * recovery codes (FR-AUTH-7). For an operator on the host; there is no
 * route for it. Prints the outcome, not to the logs.
 */
const [email] = process.argv.slice(2);
if (email === undefined || !email.includes("@")) {
  process.stderr.write("Usage: turn-off-two-step.js <email>\n");
  process.exit(2);
}
let config;
try {
  config = loadConfig(process.env);
} catch (error) {
  if (error instanceof ConfigError) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
  throw error;
}
const context = await NestFactory.createApplicationContext(
  WorkerModule.forRoot(config, { worker: { consume: false } }),
  { logger: false },
);
try {
  const wasOn = await turnOffTwoStep(context.get<PrismaClient>(PRISMA), email);
  process.stdout.write(
    wasOn
      ? "Two-step verification is now off for that account.\n"
      : "No account at that address had two-step verification on.\n",
  );
} finally {
  await context.close();
}
