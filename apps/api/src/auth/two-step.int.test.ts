import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  Me,
  ProblemDetails,
  TwoStepEnabled,
  TwoStepSetup,
} from "@goliveboard/contracts";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

import { DEMO_EMAIL_DOMAIN } from "../demo/demo-accounts.js";
import { ApiClient, TEST_PASSWORD } from "../testing/api-client.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { TestClock } from "../testing/fakes.js";
import { createTestApp } from "../testing/test-app.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { codeAt, fromBase32, stepAt } from "./totp.js";
import { turnOffTwoStep } from "./two-step.queries.js";

const STEP_MS = 30_000;
const FIRST_SECRET = "f".repeat(40);
const SECOND_SECRET = "s".repeat(40);

let addressCounter = 0;
const newAddress = () => `198.18.41.${String((addressCounter += 1) % 250)}`;

describe("two-step verification (FR-AUTH-7)", () => {
  let database: TestDatabase;
  let app: NestExpressApplication;
  const clock = new TestClock();
  const env = (jwt: Record<string, string>) => ({
    DATABASE_URL: database.url,
    VALKEY_URL: inject("valkeyUrl"),
    TRUST_PROXY_HOPS: "1",
    ...jwt,
  });

  beforeAll(async () => {
    database = await createTestDatabase();
    app = await createTestApp({
      env: env({ JWT_SECRET: FIRST_SECRET }),
      clock,
    });
  });

  afterAll(async () => {
    await app.close();
    await database.drop();
  });

  const api = (on = app) => new ApiClient(on, newAddress());

  /** An owner with two-step verification on, and what they were given. */
  async function withTwoStep(client = api()) {
    const session = await client.newOwner();
    const setup = await client.send(session, "post", "/me/two-step/setup");
    expect(setup.status, setup.text).toBe(200);
    const { secret, qrCode } = TwoStepSetup.parse(setup.body);
    const key = fromBase32(secret);
    const code = (offsetSteps = 0) =>
      codeAt(
        key,
        stepAt(new Date(clock.now().getTime() + offsetSteps * STEP_MS)),
      );
    const confirmed = await client.send(
      session,
      "post",
      "/me/two-step/confirm",
      {
        password: TEST_PASSWORD,
        code: code(),
      },
    );
    expect(confirmed.status, confirmed.text).toBe(200);
    const { recoveryCodes } = TwoStepEnabled.parse(confirmed.body);
    return { session, code, recoveryCodes, qrCode, secret };
  }

  const signIn = (client: ApiClient, email: string, code?: string) =>
    client.signIn(email, TEST_PASSWORD, code);

  const problem = (body: unknown) => ProblemDetails.parse(body);

  it("turns on with the app's code and the password, and is then asked for at sign-in", async () => {
    const client = api();
    const session = await client.newOwner();
    const setup = TwoStepSetup.parse(
      (await client.send(session, "post", "/me/two-step/setup")).body,
    );
    expect(setup.qrCode).toMatch(/^data:image\/png;base64,/);
    expect(setup.secret).toMatch(/^([A-Z2-7]{4} )+[A-Z2-7]{1,4}$/);
    const key = fromBase32(setup.secret);
    const now = codeAt(key, stepAt(clock.now()));
    const wrong = now === "000000" ? "111111" : "000000";

    const badCode = await client.send(session, "post", "/me/two-step/confirm", {
      password: TEST_PASSWORD,
      code: wrong,
    });
    const badPassword = await client.send(
      session,
      "post",
      "/me/two-step/confirm",
      {
        password: "not my password",
        code: now,
      },
    );
    expect(problem(badCode.body).errors).toEqual([
      expect.objectContaining({ path: "code" }),
    ]);
    expect(problem(badPassword.body).errors).toEqual([
      expect.objectContaining({ path: "password" }),
    ]);
    // Not on yet: the password alone still signs in.
    expect((await signIn(client, session.email)).status).toBe(204);

    const on = await client.send(session, "post", "/me/two-step/confirm", {
      password: TEST_PASSWORD,
      code: now,
    });
    expect(on.status, on.text).toBe(200);
    expect(TwoStepEnabled.parse(on.body).recoveryCodes).toHaveLength(10);
    expect(Me.parse((await client.get(session, "/me")).body).user.twoStep).toBe(
      true,
    );

    const without = await signIn(client, session.email);
    expect(without.status).toBe(401);
    expect(problem(without.body).code).toBe("SECOND_FACTOR_REQUIRED");
    expect(without.headers["set-cookie"]).toBeUndefined();
    const mistaken = await signIn(client, session.email, wrong);
    expect(problem(mistaken.body).code).toBe("SECOND_FACTOR_INVALID");
    clock.advance(STEP_MS);
    const next = codeAt(key, stepAt(clock.now()));
    expect((await signIn(client, session.email, next)).status).toBe(204);
    // A code works once.
    expect(problem((await signIn(client, session.email, next)).body).code).toBe(
      "SECOND_FACTOR_INVALID",
    );
  });

  it("takes each recovery code once, however it is typed", async () => {
    const client = api();
    const { session, recoveryCodes } = await withTwoStep(client);
    const [first = ""] = recoveryCodes;

    expect(
      (
        await signIn(
          client,
          session.email,
          ` ${first.toUpperCase().replace("-", "")} `,
        )
      ).status,
    ).toBe(204);
    expect(
      problem((await signIn(client, session.email, first)).body).code,
    ).toBe("SECOND_FACTOR_INVALID");
  });

  it("asking for the code does not count as a failed sign-in", async () => {
    const client = api();
    const { session, code } = await withTwoStep(client);

    for (let attempt = 0; attempt < 12; attempt += 1) {
      expect(problem((await signIn(client, session.email)).body).code).toBe(
        "SECOND_FACTOR_REQUIRED",
      );
    }
    clock.advance(STEP_MS);
    expect((await signIn(client, session.email, code())).status).toBe(204);
  });

  it("turns off with the password and a code, leaving the password alone", async () => {
    const client = api();
    const { session, code } = await withTwoStep(client);
    clock.advance(STEP_MS);

    const refused = await client.send(session, "post", "/me/two-step/disable", {
      password: TEST_PASSWORD,
      code: "12345",
    });
    expect(problem(refused.body).errors).toEqual([
      expect.objectContaining({ path: "code" }),
    ]);
    const off = await client.send(session, "post", "/me/two-step/disable", {
      password: TEST_PASSWORD,
      code: code(),
    });

    expect(off.status, off.text).toBe(204);
    expect((await signIn(client, session.email)).status).toBe(204);
    const [left] = await database.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM recovery_codes
       JOIN users ON users.id = recovery_codes.user_id WHERE users.email = $1`,
      [session.email],
    );
    expect(left?.n).toBe(0);
  });

  it("is set up once, and not for the demo's shared accounts", async () => {
    const client = api();
    const { session } = await withTwoStep(client);

    const again = await client.send(session, "post", "/me/two-step/setup");
    expect(problem(again.body).code).toBe("TWO_STEP_ALREADY_ON");

    const demo = await client.newOwner();
    await database.query("UPDATE users SET email = $2 WHERE email = $1", [
      demo.email,
      `visitor-${String(Date.now())}@${DEMO_EMAIL_DOMAIN}`,
    ]);
    const refused = await client.send(demo, "post", "/me/two-step/setup");
    expect(refused.status).toBe(403);
    expect(problem(refused.body).code).toBe("DEMO_RESTRICTED");
  });

  it("keeps the secret sealed, and opens it after the JWT secret is rotated", async () => {
    const { session, code, secret } = await withTwoStep();
    const [stored] = await database.query<{
      totp_secret: Buffer;
      totp_key_id: string;
    }>("SELECT totp_secret, totp_key_id FROM users WHERE email = $1", [
      session.email,
    ]);
    const raw = fromBase32(secret);
    expect(stored?.totp_secret.includes(raw)).toBe(false);
    expect(stored?.totp_secret.toString("latin1")).not.toContain(
      raw.toString("base64"),
    );

    const rotated = await createTestApp({
      env: env({
        JWT_SECRET: SECOND_SECRET,
        JWT_SECRET_PREVIOUS: FIRST_SECRET,
      }),
      clock,
    });
    try {
      clock.advance(STEP_MS);
      expect((await signIn(api(rotated), session.email, code())).status).toBe(
        204,
      );
    } finally {
      await rotated.close();
    }
    const [resealed] = await database.query<{ totp_key_id: string }>(
      "SELECT totp_key_id FROM users WHERE email = $1",
      [session.email],
    );
    expect(resealed?.totp_key_id).not.toBe(stored?.totp_key_id);
  });

  it("can be turned off by an operator, for an owner who lost the app and the codes", async () => {
    const client = api();
    const { session } = await withTwoStep(client);

    expect(
      await turnOffTwoStep(app.get<PrismaClient>(PRISMA), session.email),
    ).toBe(true);
    expect(
      await turnOffTwoStep(app.get<PrismaClient>(PRISMA), session.email),
    ).toBe(false);

    expect((await signIn(client, session.email)).status).toBe(204);
    const [left] = await database.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM recovery_codes
       JOIN users ON users.id = recovery_codes.user_id WHERE users.email = $1`,
      [session.email],
    );
    expect(left?.n).toBe(0);
  });
});
