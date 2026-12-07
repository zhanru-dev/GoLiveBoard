import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  InviteRequestList,
  InviteRequestView,
  ProblemDetails,
  SignUpCodeList,
} from "@goliveboard/contracts";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  inject,
  it,
} from "vitest";

import { digestSignUpCode } from "../auth/sign-up-codes.js";
import { PRISMA } from "../database/prisma.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import {
  ApiClient,
  TEST_PASSWORD,
  type TestSession,
  uniqueEmail,
} from "../testing/api-client.js";
import { createTestDatabase, type TestDatabase } from "../testing/database.js";
import { CapturingMailer, TestClock } from "../testing/fakes.js";
import { createTestApp } from "../testing/test-app.js";
import { purgeInviteRequests } from "./invite-requests.queries.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const LEGACY = "kestrel-lantern-orbit-4412";
const ADMIN = uniqueEmail("admin");

let addressCounter = 0;
const newAddress = () => `198.18.31.${String((addressCounter += 1) % 250)}`;

describe("requests for an invite code (FR-ADM-2)", () => {
  let database: TestDatabase;
  let app: NestExpressApplication;
  let admin: TestSession;
  const mailer = new CapturingMailer();
  const clock = new TestClock();

  beforeAll(async () => {
    database = await createTestDatabase();
    app = await createTestApp({
      env: {
        DATABASE_URL: database.url,
        VALKEY_URL: inject("valkeyUrl"),
        TRUST_PROXY_HOPS: "1",
        PLATFORM_ADMIN_EMAIL: ADMIN,
        SIGN_UP_CODE_REQUIRED: "true",
        SIGN_UP_CODES: `legacy:${digestSignUpCode(LEGACY).toString("hex")}`,
      },
      mailer,
      clock,
    });
    await api().signUp(ADMIN, TEST_PASSWORD, "Zhan", LEGACY);
  });

  afterAll(async () => {
    await app.close();
    await database.drop();
  });

  beforeEach(async () => {
    admin = await api().session(ADMIN);
  });

  const api = () => new ApiClient(app, newAddress());

  const ask = (email: string, extra: object = {}, client: ApiClient = api()) =>
    client.post("/auth/invite-requests", {
      name: "Grace Hopper",
      email,
      reason: "Our launch in March.",
      ...extra,
    });

  const requests = async () => {
    const response = await api().get(admin, "/admin/invite-requests");
    expect(response.status, response.text).toBe(200);
    return InviteRequestList.parse(response.body).items;
  };
  const requestOf = async (email: string) =>
    (await requests()).filter((request) => request.email === email);

  const answer = (id: string, decision: "approve" | "decline") =>
    api().send(admin, "post", `/admin/invite-requests/${id}/${decision}`);

  it("records a request and tells the admin, answering the same whatever happens", async () => {
    const email = uniqueEmail("grace");

    const first = await ask(email);
    const again = await ask(email);
    const robotEmail = uniqueEmail("robot");
    const robot = await ask(robotEmail, { website: "https://spam.example" });

    for (const response of [first, again, robot]) {
      expect(response.status).toBe(202);
      expect(response.body).toEqual({ status: "accepted" });
    }
    expect(await requestOf(email)).toEqual([
      expect.objectContaining({
        name: "Grace Hopper",
        reason: "Our launch in March.",
        status: "PENDING",
      }),
    ]);
    expect(await requestOf(robotEmail)).toEqual([]);
    const told = mailer.to(ADMIN).filter(({ text }) => text.includes(email));
    expect(told.map(({ subject }) => subject)).toEqual([
      "Invite code request: Grace Hopper",
    ]);
    expect(told[0]?.text).toContain("/admin/invites");
  });

  it("approves with a code for that address, used once, emailed and never shown", async () => {
    const email = uniqueEmail("alan");
    await ask(email);
    const [request] = await requestOf(email);

    const approved = await answer(request?.id ?? "", "approve");

    expect(approved.status, approved.text).toBe(200);
    expect(InviteRequestView.parse(approved.body).status).toBe("APPROVED");
    expect(JSON.stringify(approved.body)).not.toMatch(
      /[0-9A-Z]{5}-[0-9A-Z]{5}/,
    );
    const [sent] = mailer.to(email);
    expect(sent?.subject).toBe("Your GoLiveBoard invite code");
    const code =
      /([0-9A-Z]{5}-){3}[0-9A-Z]{5}/.exec(sent?.text ?? "")?.[0] ?? "";
    expect(sent?.text).toContain("It works once, for this email address");
    const codes = SignUpCodeList.parse(
      (await api().get(admin, "/admin/sign-up-codes")).body,
    ).items;
    const made = codes.find((item) => item.email === email);
    expect(made).toMatchObject({ maxUses: 1, status: "ACTIVE" });
    expect(made?.label).toMatch(/^request-[0-9a-z]{8}$/);
    expect(Date.parse(made?.expiresAt ?? "")).toBe(
      clock.now().getTime() + 14 * DAY_MS,
    );

    // For that address only, and once.
    expect(
      (await api().signUp(uniqueEmail("other"), TEST_PASSWORD, "Eve", code))
        .status,
    ).toBe(403);
    expect(
      (await api().signUp(email, TEST_PASSWORD, "Alan", code)).status,
    ).toBe(202);
    expect(
      (await api().signUp(email.toUpperCase(), TEST_PASSWORD, "Alan", code))
        .status,
    ).toBe(403);
  });

  it("declines without a word, and answers each request once", async () => {
    const email = uniqueEmail("eve");
    await ask(email);
    const [request] = await requestOf(email);

    const declined = await answer(request?.id ?? "", "decline");
    const late = await answer(request?.id ?? "", "approve");

    expect(InviteRequestView.parse(declined.body).status).toBe("DECLINED");
    expect(mailer.to(email)).toEqual([]);
    expect(late.status).toBe(409);
    expect(ProblemDetails.parse(late.body).code).toBe(
      "INVITE_REQUEST_ANSWERED",
    );
  });

  it("keeps the requests from anyone but the admin", async () => {
    const email = uniqueEmail("mallory");
    await api().signUp(email, TEST_PASSWORD, "Mallory", LEGACY);
    const other = await api().session(email);
    await ask(uniqueEmail("victim"));
    const [waiting] = (await requests()).filter(
      ({ status }) => status === "PENDING",
    );

    for (const response of [
      await api().get(other, "/admin/invite-requests"),
      await api().send(
        other,
        "post",
        `/admin/invite-requests/${waiting?.id ?? ""}/approve`,
      ),
    ]) {
      expect(response.status).toBe(404);
    }
  });

  it("limits requests per address, and quietly per email", async () => {
    const client = api();
    for (let request = 0; request < 5; request += 1) {
      expect((await ask(uniqueEmail("burst"), {}, client)).status).toBe(202);
    }
    expect((await ask(uniqueEmail("burst"), {}, client)).status).toBe(429);

    // One person asking again and again, from anywhere: the fourth in a
    // day is answered like the others and goes nowhere.
    const email = uniqueEmail("persistent");
    for (let round = 0; round < 3; round += 1) {
      await ask(email);
      const [waiting] = (await requestOf(email)).filter(
        ({ status }) => status === "PENDING",
      );
      await answer(waiting?.id ?? "", "decline");
    }
    expect((await ask(email)).status).toBe(202);
    expect(
      (await requestOf(email)).filter(({ status }) => status === "PENDING"),
    ).toEqual([]);
  });

  it("deletes answered requests after 30 days, and unanswered ones after 90", async () => {
    const now = clock.now();
    const days = (n: number) => new Date(now.getTime() - n * DAY_MS);
    const rows: [string, string, Date, Date | null][] = [
      ["old-answer", "DECLINED", days(40), days(31)],
      ["recent-answer", "APPROVED", days(40), days(29)],
      ["old-wait", "PENDING", days(91), null],
      ["recent-wait", "PENDING", days(89), null],
    ];
    for (const [name, status, createdAt, decidedAt] of rows) {
      await database.query(
        `INSERT INTO invite_requests (name, email, status, created_at, decided_at)
         VALUES ($1, $2, $3::invite_request_status, $4, $5)`,
        [name, uniqueEmail(name), status, createdAt, decidedAt],
      );
    }

    const deleted = await purgeInviteRequests(
      app.get<PrismaClient>(PRISMA),
      now,
    );

    expect(deleted).toBe(2);
    const left = await database.query<{ name: string }>(
      "SELECT name FROM invite_requests WHERE name LIKE '%-answer' OR name LIKE '%-wait' ORDER BY name",
    );
    expect(left.map(({ name }) => name)).toEqual([
      "recent-answer",
      "recent-wait",
    ]);
  });
});
