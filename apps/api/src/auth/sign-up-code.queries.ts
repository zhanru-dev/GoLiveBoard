import type { Prisma } from "../generated/prisma/client.js";
import { signUpCodeDigests } from "./sign-up-codes.js";

/** A stored invite code, as sign-up needs it. */
export interface SignUpCodeRef {
  readonly id: string;
  readonly label: string;
}

interface CodeState {
  /** Bound to one address (an approved request, FR-ADM-2), or null. */
  readonly email: string | null;
  readonly max_uses: number | null;
  readonly expires_at: Date | null;
  readonly withdrawn_at: Date | null;
  readonly used: number;
}

/** The stored code that a typed code matches, if any (FR-WS-1). */
export async function findSignUpCode(
  client: Prisma.TransactionClient,
  code: string,
): Promise<SignUpCodeRef | undefined> {
  const found = await client.signUpCode.findFirst({
    where: {
      digest: {
        in: signUpCodeDigests(code).map((digest) => new Uint8Array(digest)),
      },
    },
    select: { id: true, label: true },
  });
  return found ?? undefined;
}

function usable(
  state: CodeState | undefined,
  now: Date,
  email: string,
): boolean {
  return (
    state?.withdrawn_at === null &&
    (state.expires_at === null || state.expires_at > now) &&
    (state.max_uses === null || state.used < state.max_uses) &&
    (state.email === null || state.email.toLowerCase() === email.toLowerCase())
  );
}

async function stateOf(
  client: Prisma.TransactionClient,
  codeId: string,
): Promise<CodeState | undefined> {
  const [state] = await client.$queryRaw<CodeState[]>`
    SELECT email::text AS email, max_uses, expires_at, withdrawn_at,
      (SELECT count(*)::int FROM sign_up_code_uses WHERE code_id = code.id) AS used
    FROM sign_up_codes AS code WHERE id = ${codeId}::uuid`;
  return state;
}

/**
 * Whether the code may be used now, by this address: not withdrawn,
 * expired or used up, and, if it was made for one address, by that one.
 */
export async function isUsable(
  client: Prisma.TransactionClient,
  code: SignUpCodeRef,
  now: Date,
  email: string,
): Promise<boolean> {
  return usable(await stateOf(client, code.id), now, email);
}

/**
 * Locks the code's row and decides again whether it may be used: in the
 * transaction that records the use, so two sign-ups at once cannot both
 * take its last one, and a withdrawal waits for them.
 */
export async function claimSignUpCode(
  tx: Prisma.TransactionClient,
  code: SignUpCodeRef,
  now: Date,
  email: string,
): Promise<boolean> {
  // The lock first, on its own: a statement that waited for it would
  // still count the uses as they were before the wait (read committed).
  await tx.$queryRaw`
    SELECT id FROM sign_up_codes WHERE id = ${code.id}::uuid FOR UPDATE`;
  return usable(await stateOf(tx, code.id), now, email);
}

/** What the admin's list says of a code. */
export function signUpCodeStatus(
  state: Omit<CodeState, "email">,
  now: Date,
): "ACTIVE" | "USED_UP" | "EXPIRED" | "WITHDRAWN" {
  if (state.withdrawn_at !== null) return "WITHDRAWN";
  if (state.max_uses !== null && state.used >= state.max_uses) return "USED_UP";
  if (state.expires_at !== null && state.expires_at <= now) return "EXPIRED";
  return "ACTIVE";
}
