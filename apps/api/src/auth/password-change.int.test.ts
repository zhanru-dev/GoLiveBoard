import type { NestExpressApplication } from "@nestjs/platform-express";
import { ProblemDetails } from "@goliveboard/contracts";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

import { DEMO_EMAIL_DOMAIN } from "../demo/demo-accounts.js";
import {
  ApiClient,
  TEST_PASSWORD,
  type TestSession,
  tokenFromEmail,
} from "../testing/api-client.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { CapturingMailer, PausingPasswordHasher } from "../testing/fakes.js";
import { createTestApp } from "../testing/test-app.js";

const NEW_PASSWORD = "a brand new passphrase";

let addressCounter = 0;
const newAddress = () => `198.18.21.${String((addressCounter += 1) % 250)}`;

describe("changing the password while signed in (FR-AUTH-6)", () => {
  let database: TestDatabase;
  let app: NestExpressApplication;
  const mailer = new CapturingMailer();
  const passwords = new PausingPasswordHasher();

  beforeAll(async () => {
    database = await createTestDatabase();
    app = await createTestApp({
      env: {
        DATABASE_URL: database.url,
        VALKEY_URL: inject("valkeyUrl"),
        TRUST_PROXY_HOPS: "1",
      },
      mailer,
      passwordHasher: passwords,
    });
  });

  afterAll(async () => {
    await app.close();
    await database.drop();
  });

  const api = () => new ApiClient(app, newAddress());

  const change = (
    client: ApiClient,
    session: TestSession,
    currentPassword: string,
    newPassword = NEW_PASSWORD,
  ) =>
    client.send(session, "put", "/me/password", {
      currentPassword,
      newPassword,
    });

  const problem = (body: unknown) => ProblemDetails.parse(body);

  it("changes it, keeps this session, signs out the others and tells the inbox", async () => {
    const client = api();
    const here = await client.newOwner();
    const elsewhere = await client.session(here.email);

    const response = await change(client, here, TEST_PASSWORD);

    expect(response.status, response.text).toBe(204);
    expect((await client.get(here, "/me")).status).toBe(200);
    expect((await client.get(elsewhere, "/me")).status).toBe(401);
    expect((await client.signIn(here.email)).status).toBe(401);
    expect((await client.signIn(here.email, NEW_PASSWORD)).status).toBe(204);
    const [told] = mailer.to(here.email).slice(-1);
    expect(told?.subject).toBe("Your GoLiveBoard password was changed");
    expect(told?.text).toContain("/forgot-password");
  });

  it("refuses a wrong current password beside its field, and changes nothing", async () => {
    const client = api();
    const here = await client.newOwner();
    const elsewhere = await client.session(here.email);

    const response = await change(client, here, "not my password");

    expect(response.status).toBe(400);
    expect(problem(response.body).errors).toEqual([
      expect.objectContaining({
        path: "currentPassword",
        message: "That is not your current password.",
      }),
    ]);
    expect((await client.get(elsewhere, "/me")).status).toBe(200);
    expect((await client.signIn(here.email)).status).toBe(204);
  });

  it("of two changes from the same password at once, takes only the first to finish", async () => {
    const client = api();
    const here = await client.newOwner();

    // One change checks the current password, then stops; another, from
    // the same password, completes in that gap.
    const pause = passwords.pauseNextVerify();
    const slow = Promise.resolve(
      change(client, here, TEST_PASSWORD, "the slower passphrase"),
    );
    await pause.reached;
    expect(
      (await change(client, here, TEST_PASSWORD, "the quicker passphrase"))
        .status,
    ).toBe(204);
    pause.release();
    const late = await slow;

    expect(late.status).toBe(400);
    expect(
      (await client.signIn(here.email, "the slower passphrase")).status,
    ).toBe(401);
    expect(
      (await client.signIn(here.email, "the quicker passphrase")).status,
    ).toBe(204);
  });

  it("asks for a password other than the current one", async () => {
    const client = api();
    const here = await client.newOwner();

    const response = await change(client, here, TEST_PASSWORD, TEST_PASSWORD);

    expect(response.status).toBe(400);
    expect(problem(response.body).errors).toEqual([
      expect.objectContaining({ path: "newPassword" }),
    ]);
  });

  it("cancels a reset link still out", async () => {
    const client = api();
    const here = await client.newOwner();
    await client.post("/auth/password-reset/request", { email: here.email });
    const token = tokenFromEmail(mailer.to(here.email).at(-1)?.text ?? "");

    expect((await change(client, here, TEST_PASSWORD)).status).toBe(204);

    const reset = await client.post("/auth/password-reset/confirm", {
      token,
      password: "yet another passphrase",
    });
    expect(problem(reset.body).code).toBe("TOKEN_INVALID");
  });

  it("allows a few attempts, so an open session cannot be used to guess it", async () => {
    const client = api();
    const here = await client.newOwner();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(
        (await change(client, here, `guess ${String(attempt)}`)).status,
      ).toBe(400);
    }
    const blocked = await change(client, here, TEST_PASSWORD);

    expect(blocked.status).toBe(429);
    expect((await client.signIn(here.email)).status).toBe(204);
  });

  it("is not for the demo's shared accounts", async () => {
    const client = api();
    const here = await client.newOwner();
    await database.query("UPDATE users SET email = $2 WHERE email = $1", [
      here.email,
      `visitor-${String(Date.now())}@${DEMO_EMAIL_DOMAIN}`,
    ]);

    const response = await change(client, here, TEST_PASSWORD);

    expect(response.status).toBe(403);
    expect(problem(response.body).code).toBe("DEMO_RESTRICTED");
  });
});
