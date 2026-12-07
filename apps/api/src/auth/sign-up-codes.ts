import { createHash, randomInt } from "node:crypto";

/**
 * Invite codes for sign-up (FR-WS-1). The deployment keeps only their
 * SHA-256 digests, each with a label naming who it was given to, so a code
 * can be withdrawn on its own and the log says which one was used. The
 * codes themselves are random and long, so a digest cannot be reversed.
 */
export interface SignUpCodeDigest {
  readonly label: string;
  readonly sha256: Buffer;
}

const ENTRY = /^([a-z0-9][a-z0-9-]{0,39}):([0-9a-f]{64})$/;

/**
 * Reads `label:hex digest` entries, separated by commas. Labels are short,
 * lower-case and unique.
 *
 * @throws Error naming the first entry that does not fit
 */
export function parseSignUpCodes(value: string): SignUpCodeDigest[] {
  const digests: SignUpCodeDigest[] = [];
  for (const raw of value.split(",")) {
    const entry = raw.trim();
    const match = ENTRY.exec(entry);
    if (match === null) {
      throw new Error(
        `"${entry.slice(0, 40)}" is not label:sha256 (a lower-case label, a colon and 64 hex digits)`,
      );
    }
    const [, label = "", hex = ""] = match;
    if (digests.some((digest) => digest.label === label)) {
      throw new Error(`The label "${label}" is used twice`);
    }
    digests.push({ label, sha256: Buffer.from(hex, "hex") });
  }
  return digests;
}

/** The digest stored for `code`: what the runbook asks you to compute. */
export function digestSignUpCode(code: string): Buffer {
  return createHash("sha256").update(code.trim(), "utf8").digest();
}

/** Crockford's base 32: no I, L, O or U, so nothing reads as another. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * A new invite code: 20 characters in groups of five, 100 random bits
 * (`K7QX2-9MDTR-4WZB8-HNC3P`). Long enough that it cannot be guessed
 * within the sign-up limit, short enough to read out.
 */
export function generateSignUpCode(): string {
  const groups: string[] = [];
  for (let group = 0; group < 4; group += 1) {
    let text = "";
    for (let character = 0; character < 5; character += 1) {
      text += ALPHABET.charAt(randomInt(ALPHABET.length));
    }
    groups.push(text);
  }
  return groups.join("-");
}

/**
 * The digests a code typed at sign-up may be stored under: as typed
 * (trimmed), for codes imported from SIGN_UP_CODES, and the way new codes
 * are stored, so case, spaces and hyphens do not matter for those.
 */
export function signUpCodeDigests(code: string): Buffer[] {
  const asTyped = digestSignUpCode(code);
  const normalised = digestSignUpCode(normaliseSignUpCode(code));
  return asTyped.equals(normalised) ? [asTyped] : [asTyped, normalised];
}

/** How a new code is stored: upper case, without spaces or hyphens. */
export function normaliseSignUpCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, "");
}
