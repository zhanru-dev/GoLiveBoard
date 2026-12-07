import type { PrismaClient } from "../generated/prisma/client.js";

/**
 * Turns two-step verification off for one account, with its recovery
 * codes: for an operator, when its owner has lost both the app and the
 * codes (docs/runbooks/issue-an-invite-code.md). The account then signs in
 * with its password alone, and can set it up again.
 *
 * @returns whether it was on
 */
export async function turnOffTwoStep(
  prisma: Pick<PrismaClient, "$transaction">,
  email: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { email },
      select: { id: true, totpSecret: true },
    });
    if (user === null || user.totpSecret === null) {
      return false;
    }
    await tx.user.update({
      where: { id: user.id },
      data: {
        totpSecret: null,
        totpKeyId: null,
        totpEnabledAt: null,
        totpLastStep: null,
      },
    });
    await tx.recoveryCode.deleteMany({ where: { userId: user.id } });
    return true;
  });
}
