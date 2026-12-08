import type {
  EmailBounceReason,
  EmailDeliveryStatus,
} from "@goliveboard/contracts";

import type { PrismaClient } from "../generated/prisma/client.js";

/** What became of an email to an attendee, and when (FR-AD-7). */
export interface EmailStatusChange {
  readonly attendeeId: string;
  readonly status: EmailDeliveryStatus;
  readonly reason: EmailBounceReason | null;
  readonly at: Date;
}

/**
 * Keeps the latest email's fate on the attendee. Reports can arrive out of
 * order (SNS retries, a reminder's delivery after a later bounce), so one
 * older than what is kept changes nothing; an erased attendee keeps none.
 *
 * @returns whether it was kept
 */
export async function recordEmailStatus(
  prisma: Pick<PrismaClient, "attendee">,
  change: EmailStatusChange,
): Promise<boolean> {
  const { count } = await prisma.attendee.updateMany({
    where: {
      id: change.attendeeId,
      status: { not: "ERASED" },
      OR: [{ emailStatusAt: null }, { emailStatusAt: { lte: change.at } }],
    },
    data: {
      emailStatus: change.status,
      emailStatusAt: change.at,
      emailBounceReason: change.reason,
    },
  });
  return count > 0;
}
