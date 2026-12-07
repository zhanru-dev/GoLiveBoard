import type { PrismaClient } from "../generated/prisma/client.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Answered requests are kept this long after the answer, then deleted. */
export const ANSWERED_REQUEST_DAYS = 30;

/** Requests never answered are deleted this long after they came. */
export const WAITING_REQUEST_DAYS = 90;

/**
 * Deletes what is kept no longer (UK GDPR): requests answered more than 30
 * days ago, and requests never answered after 90 days. A code made for a
 * request stays, without the request.
 *
 * @returns how many were deleted
 */
export async function purgeInviteRequests(
  prisma: Pick<PrismaClient, "inviteRequest">,
  now: Date,
): Promise<number> {
  const { count } = await prisma.inviteRequest.deleteMany({
    where: {
      OR: [
        {
          status: { not: "PENDING" },
          decidedAt: {
            lt: new Date(now.getTime() - ANSWERED_REQUEST_DAYS * DAY_MS),
          },
        },
        {
          status: "PENDING",
          createdAt: {
            lt: new Date(now.getTime() - WAITING_REQUEST_DAYS * DAY_MS),
          },
        },
      ],
    },
  });
  return count;
}
