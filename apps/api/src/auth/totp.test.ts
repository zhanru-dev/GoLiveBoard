import { describe, expect, it } from "vitest";

import {
  base32,
  codeAt,
  fromBase32,
  matchingStep,
  otpauthUri,
  stepAt,
  totpKey,
} from "./totp.js";

// RFC 6238, appendix B: the SHA-1 secret and its codes (last 6 digits).
const RFC_SECRET = Buffer.from("12345678901234567890", "ascii");
const at = (seconds: number) => new Date(seconds * 1000);

describe("TOTP (FR-AUTH-7)", () => {
  it.each([
    [59, "287082"],
    [1_111_111_109, "081804"],
    [1_111_111_111, "050471"],
    [1_234_567_890, "005924"],
    [2_000_000_000, "279037"],
    [20_000_000_000, "353130"],
  ])("gives RFC 6238's code at %i seconds", (seconds, code) => {
    expect(codeAt(RFC_SECRET, stepAt(at(seconds)))).toBe(code);
  });

  it("accepts the code of this step or either side, once", () => {
    const now = at(1_111_111_111);
    const step = stepAt(now);
    const code = (offset: number) => codeAt(RFC_SECRET, step + offset);

    expect(matchingStep(RFC_SECRET, code(0), now, null)).toBe(step);
    expect(matchingStep(RFC_SECRET, code(-1), now, null)).toBe(step - 1);
    expect(matchingStep(RFC_SECRET, code(1), now, null)).toBe(step + 1);
    expect(matchingStep(RFC_SECRET, code(2), now, null)).toBeUndefined();
    expect(matchingStep(RFC_SECRET, code(-2), now, null)).toBeUndefined();
    // Used already: neither it nor an older one works again.
    expect(matchingStep(RFC_SECRET, code(0), now, step)).toBeUndefined();
    expect(matchingStep(RFC_SECRET, code(-1), now, step)).toBeUndefined();
    expect(matchingStep(RFC_SECRET, code(1), now, step)).toBe(step + 1);
  });

  it("takes a code typed with a space, and nothing that is not six digits", () => {
    const now = at(1_111_111_111);
    const code = codeAt(RFC_SECRET, stepAt(now));

    expect(
      matchingStep(
        RFC_SECRET,
        `${code.slice(0, 3)} ${code.slice(3)}`,
        now,
        null,
      ),
    ).toBe(stepAt(now));
    expect(
      matchingStep(RFC_SECRET, code.slice(0, 5), now, null),
    ).toBeUndefined();
    expect(matchingStep(RFC_SECRET, `${code}0`, now, null)).toBeUndefined();
  });

  it("writes the secret in base 32 inside the URI apps read", () => {
    expect(base32(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(fromBase32("mzxw 6ytb oi").toString()).toBe("foobar");
    expect(fromBase32(base32(RFC_SECRET))).toEqual(RFC_SECRET);
    const uri = new URL(otpauthUri(RFC_SECRET, "ada@example.com"));

    expect(uri.protocol).toBe("otpauth:");
    expect(uri.host).toBe("totp");
    expect(decodeURIComponent(uri.pathname)).toBe(
      "/GoLiveBoard:ada@example.com",
    );
    expect(uri.searchParams.get("secret")).toBe(base32(RFC_SECRET));
    expect(uri.searchParams.get("issuer")).toBe("GoLiveBoard");
  });

  it("derives a 32-byte sealing key from the JWT secret, the same each time", () => {
    const key = totpKey("a".repeat(32));

    expect(key).toHaveLength(32);
    expect(totpKey("a".repeat(32))).toEqual(key);
    expect(totpKey("b".repeat(32))).not.toEqual(key);
  });
});
