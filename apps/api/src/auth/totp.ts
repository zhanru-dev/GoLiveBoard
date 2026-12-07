import {
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * Time-based one-time passwords (RFC 6238, as authenticator apps use them):
 * HMAC-SHA-1, 30-second steps, 6 digits. FR-AUTH-7.
 */
const STEP_SECONDS = 30;
const DIGITS = 6;
/** A code from the step before or after is accepted: clocks drift. */
const WINDOW = 1;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let text = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      text += BASE32.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) {
    text += BASE32.charAt((value << (5 - bits)) & 31);
  }
  return text;
}

/** The bytes of a base-32 text; spaces and case do not matter. */
export function fromBase32(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const character of text.toUpperCase().replace(/[\s=]/g, "")) {
    const index = BASE32.indexOf(character);
    if (index === -1) {
      throw new Error("Not base 32");
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** A new secret: 160 random bits, as RFC 4226 recommends. */
export function newTotpSecret(): Buffer {
  return randomBytes(20);
}

/** The time step a moment falls in. */
export function stepAt(now: Date): number {
  return Math.floor(now.getTime() / 1000 / STEP_SECONDS);
}

/** The code for a step (RFC 4226's HOTP with the step as the counter). */
export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", secret).update(counter).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * The step a typed code belongs to, if it is right for now or the step
 * either side, and later than the last one used: a code works once.
 */
export function matchingStep(
  secret: Buffer,
  typed: string,
  now: Date,
  lastStep: number | null,
): number | undefined {
  const code = typed.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) {
    return undefined;
  }
  const current = stepAt(now);
  let found: number | undefined;
  for (let step = current - WINDOW; step <= current + WINDOW; step += 1) {
    const expected = Buffer.from(codeAt(secret, step));
    if (
      timingSafeEqual(expected, Buffer.from(code)) &&
      (lastStep === null || step > lastStep) &&
      found === undefined
    ) {
      found = step;
    }
  }
  return found;
}

/** What an authenticator app reads from the QR code. */
export function otpauthUri(secret: Buffer, account: string): string {
  const issuer = "GoLiveBoard";
  const label = encodeURIComponent(`${issuer}:${account}`);
  const query = new URLSearchParams({
    secret: base32(secret),
    issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

/**
 * The key that seals two-step secrets at rest, derived from JWT_SECRET
 * (HKDF-SHA-256), so no other secret has to be configured. With
 * JWT_SECRET_PREVIOUS set during a rotation, secrets sealed before it still
 * open, and are sealed again at the next sign-in.
 */
export function totpKey(jwtSecret: string): Buffer {
  return Buffer.from(
    hkdfSync("sha256", jwtSecret, "", "goliveboard two-step secrets", 32),
  );
}
