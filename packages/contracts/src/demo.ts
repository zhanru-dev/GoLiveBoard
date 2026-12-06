import { z } from "zod";

const Instant = z.iso.datetime();

/**
 * Body of `POST /demo/reset` (`202`): when the request was recorded. The
 * worker starts the demo again in the background; it has once
 * `GET /demo/reset` gives a `resetAt` at or after `requestedAt`.
 */
export const DemoResetRequested = z.object({ requestedAt: Instant });
export type DemoResetRequested = z.infer<typeof DemoResetRequested>;

/** Body of `GET /demo/reset`: when the demo last finished starting again. */
export const DemoResetStatus = z.object({ resetAt: Instant.nullable() });
export type DemoResetStatus = z.infer<typeof DemoResetStatus>;
