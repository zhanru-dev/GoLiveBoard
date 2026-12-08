import type {
  EmailBounceReason,
  EmailDeliveryStatus,
} from "@goliveboard/contracts";

import type { PrismaClient } from "../generated/prisma/client.js";

/** What became of an email to an attendee (FR-AD-7). */
export interface EmailStatusChange {
  readonly attendeeId: string;
  readonly status: EmailDeliveryStatus;
  readonly reason: EmailBounceReason | null;
  /** When the email was sent: the same for every report on one email. */
  readonly at: Date;
}

/**
 * How far along an email's life each outcome is: a later one replaces an
 * earlier one for the same email (delivered after delayed, a complaint or
 * a bounce after delivered), never the other way round.
 */
const STAGE: Readonly<Record<EmailDeliveryStatus, number>> = {
  SENT: 0,
  DELAYED: 1,
  DELIVERED: 2,
  BOUNCED: 3,
  NOT_SENT: 3,
  COMPLAINED: 4,
};

/**
 * Keeps the latest email's fate on the attendee. Reports arrive in any
 * order (SNS retries; a reminder's delivery after a later bounce), so a
 * report on an older email changes nothing, and for the same email only
 * a later stage does. An erased attendee keeps none.
 *
 * @returns whether it was kept
 */
export async function recordEmailStatus(
  prisma: Pick<PrismaClient, "attendee">,
  change: EmailStatusChange,
): Promise<boolean> {
  const earlierStages = (Object.keys(STAGE) as EmailDeliveryStatus[]).filter(
    (status) => STAGE[status] <= STAGE[change.status],
  );
  const { count } = await prisma.attendee.updateMany({
    where: {
      id: change.attendeeId,
      status: { not: "ERASED" },
      OR: [
        { emailStatusAt: null },
        { emailStatusAt: { lt: change.at } },
        { emailStatusAt: change.at, emailStatus: { in: earlierStages } },
      ],
    },
    data: {
      emailStatus: change.status,
      emailStatusAt: change.at,
      emailBounceReason: change.reason,
    },
  });
  return count > 0;
}
