import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  CreatedSignUpCode,
  Me,
  ProblemDetails,
  SignUpCodeList,
  SignUpCodeView,
} from "@goliveboard/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { digestSignUpCode } from "../auth/sign-up-codes.js";
import {
  ApiClient,
  TEST_PASSWORD,
  type TestSession,
  uniqueEmail,
} from "../testing/api-client.js";
import {
  createTestDatabase,
  holdLock,
  type TestDatabase,
} from "../testing/database.js";
import { CapturingMailer, TestClock } from "../testing/fakes.js";
import { createTestApp } from "../testing/test-app.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const LEGACY = "kestrel-lantern-orbit-4412";
// Signed up in capitals, named in lower case: compared without regard to it.
const ADMIN = uniqueEmail("admin").toUpperCase();

describe("the platform admin's invite codes (FR-ADM-1, FR-WS-1)", () => {
  let database: TestDatabase;
  let app: NestExpressApplication;
  let api: ApiClient;
  let admin: TestSession;
  const mailer = new CapturingMailer();
  const clock = new TestClock();
  const env = () => ({
    DATABASE_URL: database.url,
    PLATFORM_ADMIN_EMAIL: ADMIN.toLowerCase(),
    SIGN_UP_CODE_REQUIRED: "true",
    SIGN_UP_CODES: `legacy:${digestSignUpCode(LEGACY).toString("hex")}`,
  });

  beforeAll(async () => {
    database = await createTestDatabase();
    app = await createTestApp({ env: env(), mailer, clock });
    api = new ApiClient(app);
    // The admin signs up like anyone, with the imported code.
    expect(
      (await api.signUp(ADMIN, TEST_PASSWORD, "Zhan", LEGACY)).status,
    ).toBe(202);
    admin = await api.session(ADMIN);
  });

  afterAll(async () => {
    await app.close();
    await database.drop();
  });

  // A fresh session each time: the clock moves on in some tests.
  beforeEach(async () => {
    admin = await api.session(ADMIN);
  });

  const list = async () => {
    const response = await api.get(admin, "/admin/sign-up-codes");
    expect(response.status, response.text).toBe(200);
    return SignUpCodeList.parse(response.body);
  };
  const byLabel = async (label: string) =>
    (await list()).items.find((code) => code.label === label);

  async function make(
    label: string,
    maxUses: number | null,
    validDays: number | null,
  ) {
    const response = await api.send(admin, "post", "/admin/sign-up-codes", {
      label,
      maxUses,
      validDays,
    });
    expect(response.status, response.text).toBe(201);
    return CreatedSignUpCode.parse(response.body);
  }

  const signUp = (code: string | undefined, email = uniqueEmail()) =>
    api.signUp(email, TEST_PASSWORD, "Ada", code);

  it("is there for the admin only: to anyone else it does not exist", async () => {
    const other = await api.session(
      await (async () => {
        const email = uniqueEmail();
        await signUp(LEGACY, email);
        return email;
      })(),
    );

    for (const call of [
      api.get(other, "/admin/sign-up-codes"),
      api.send(other, "post", "/admin/sign-up-codes", {
        label: "sneaky",
        maxUses: null,
        validDays: null,
      }),
    ]) {
      const response = await call;
      expect(response.status).toBe(404);
      expect(ProblemDetails.parse(response.body).code).toBe("NOT_FOUND");
    }
    expect(Me.parse((await api.get(other, "/me")).body).platformAdmin).toBe(
      false,
    );
    expect(Me.parse((await api.get(admin, "/me")).body).platformAdmin).toBe(
      true,
    );
    expect(await byLabel("sneaky")).toBeUndefined();
  });

  it("brings in the old parameter's codes, marked as such", async () => {
    expect(await byLabel("legacy")).toMatchObject({
      imported: true,
      maxUses: null,
      expiresAt: null,
      status: "ACTIVE",
    });
    expect((await list()).required).toBe(true);
  });

  it("makes a code shown once, which signs up as many as it allows", async () => {
    const made = await make("acme-interview", 2, 30);

    expect(made.code).toMatch(/^([0-9A-Z]{5}-){3}[0-9A-Z]{5}$/);
    expect(made.signUpCode).toMatchObject({
      label: "acme-interview",
      maxUses: 2,
      status: "ACTIVE",
      imported: false,
      uses: [],
    });
    expect(Date.parse(made.signUpCode.expiresAt ?? "")).toBe(
      clock.now().getTime() + 30 * DAY_MS,
    );
    // Never again: not in the list, nor anywhere in the database.
    expect(JSON.stringify(await list())).not.toContain(made.code);
    const stored = await database.query<{ digest: Buffer }>(
      "SELECT digest FROM sign_up_codes WHERE label = 'acme-interview'",
    );
    expect(stored[0]?.digest.toString("hex")).not.toContain(made.code);

    const first = uniqueEmail();
    expect((await signUp(made.code, first)).status).toBe(202);
    // However it is typed: case, spaces and hyphens aside.
    const typed = made.code.toLowerCase().replaceAll("-", " ");
    expect((await signUp(typed)).status).toBe(202);
    const third = await signUp(made.code);

    expect(third.status).toBe(403);
    expect(ProblemDetails.parse(third.body).code).toBe("SIGN_UP_CODE_INVALID");
    const code = await byLabel("acme-interview");
    expect(code?.status).toBe("USED_UP");
    expect(code?.uses.map(({ email }) => email)).toContain(first);
    expect(code?.uses).toHaveLength(2);
  });

  it("lets only one of two sign-ups at once take a code's last use", async () => {
    const made = await make("one-only", 1, null);
    // Both reach the code's row while it is held, then go on together.
    const lock = await holdLock(
      database.url,
      "SELECT id FROM sign_up_codes WHERE id = $1 FOR UPDATE",
      [made.signUpCode.id],
    );

    const racing = Promise.all([signUp(made.code), signUp(made.code)]);
    await lock.waitForWaiters(2);
    await lock.release();
    const answers = await racing;

    expect(answers.map(({ status }) => status).sort()).toEqual([202, 403]);
    expect((await byLabel("one-only"))?.uses).toHaveLength(1);
  });

  it("refuses a label already in use, beside its field", async () => {
    await make("globex", null, null);

    const again = await api.send(admin, "post", "/admin/sign-up-codes", {
      label: "globex",
      maxUses: 1,
      validDays: 7,
    });

    expect(again.status).toBe(400);
    expect(ProblemDetails.parse(again.body).errors).toEqual([
      expect.objectContaining({ path: "label" }),
    ]);
  });

  it("withdraws a code at once, keeping who used it and when it stopped", async () => {
    const made = await make("initech", null, null);
    const user = uniqueEmail();
    await signUp(made.code, user);

    const withdrawn = await api.send(
      admin,
      "post",
      `/admin/sign-up-codes/${made.signUpCode.id}/withdraw`,
    );
    expect(withdrawn.status, withdrawn.text).toBe(200);
    const view = SignUpCodeView.parse(withdrawn.body);
    expect(view.status).toBe("WITHDRAWN");
    expect((await signUp(made.code)).status).toBe(403);
    expect((await api.signIn(user)).status).toBe(204);

    clock.advance(60_000);
    const again = SignUpCodeView.parse(
      (
        await api.send(
          admin,
          "post",
          `/admin/sign-up-codes/${made.signUpCode.id}/withdraw`,
        )
      ).body,
    );
    expect(again.withdrawnAt).toBe(view.withdrawnAt);
  });

  it("stops a code once its days are over", async () => {
    const made = await make("hooli", null, 7);

    clock.advance(7 * DAY_MS + 1);
    admin = await api.session(ADMIN);

    expect((await signUp(made.code)).status).toBe(403);
    expect((await byLabel("hooli"))?.status).toBe("EXPIRED");
  });

  it("does not bring back an imported code that was withdrawn", async () => {
    const legacy = await byLabel("legacy");
    await api.send(
      admin,
      "post",
      `/admin/sign-up-codes/${legacy?.id ?? ""}/withdraw`,
    );

    // The API starts again, with the old parameter still set.
    const restarted = await createTestApp({ env: env(), mailer, clock });
    await restarted.close();

    expect((await byLabel("legacy"))?.status).toBe("WITHDRAWN");
    expect(
      (await list()).items.filter(({ label }) => label === "legacy"),
    ).toHaveLength(1);
    expect((await signUp(LEGACY)).status).toBe(403);
  });
});
