import { describe, expect, it } from "vitest";

import {
  digestSignUpCode,
  generateSignUpCode,
  normaliseSignUpCode,
  parseSignUpCodes,
  signUpCodeDigests,
} from "./sign-up-codes.js";

const hex = (code: string) => digestSignUpCode(code).toString("hex");

describe("parseSignUpCodes", () => {
  it("reads labelled digests separated by commas", () => {
    const digests = parseSignUpCodes(
      `acme:${hex("first-code")}, globex:${hex("second-code")}`,
    );

    expect(digests.map((digest) => digest.label)).toEqual(["acme", "globex"]);
    expect(digests[1]?.sha256).toEqual(digestSignUpCode("second-code"));
  });

  it.each([
    ["a code instead of a digest", "acme:first-code"],
    ["a digest without a label", hex("first-code")],
    ["an upper-case label", `Acme:${hex("first-code")}`],
    ["a short digest", `acme:${hex("first-code").slice(1)}`],
    ["an empty entry", `acme:${hex("first-code")},`],
  ])("refuses %s", (_, value) => {
    expect(() => parseSignUpCodes(value)).toThrow(/label:sha256/);
  });

  it("refuses a label used twice, so each code can be withdrawn on its own", () => {
    expect(() =>
      parseSignUpCodes(`acme:${hex("one")},acme:${hex("two")}`),
    ).toThrow('The label "acme" is used twice');
  });

  it("never repeats a long entry whole in its error", () => {
    const code = "a-real-code-pasted-by-mistake-instead-of-its-digest";

    expect(() => parseSignUpCodes(`acme:${code}`)).not.toThrow(code);
  });
});

describe("new codes (FR-ADM-1)", () => {
  it("are 20 characters in groups of five, none that reads as another", () => {
    const codes = Array.from({ length: 200 }, () => generateSignUpCode());

    for (const code of codes) {
      expect(code).toMatch(
        /^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/,
      );
    }
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("match however they are typed: case, spaces and hyphens aside", () => {
    const code = generateSignUpCode();
    const stored = digestSignUpCode(normaliseSignUpCode(code));

    for (const typed of [
      code,
      code.toLowerCase(),
      ` ${code.replaceAll("-", " ")} `,
    ]) {
      expect(
        signUpCodeDigests(typed).some((digest) => digest.equals(stored)),
      ).toBe(true);
    }
  });

  it("still match an imported code exactly as it was given", () => {
    const legacy = "Qx3+mixedCase/Code";

    expect(signUpCodeDigests(`  ${legacy}\n`)[0]).toEqual(
      digestSignUpCode(legacy),
    );
  });
});
