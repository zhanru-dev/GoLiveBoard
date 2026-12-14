import { expect, test } from "@playwright/test";

import { E2E_TARGET } from "./target.js";

/**
 * Smoke tests of a deployed environment (docs/06, section 4): the deploy
 * pipeline runs them against the public URL before it keeps a release, and
 * deploys the previous one again when any fails. They read what any
 * visitor can, and change nothing but a demo session.
 *
 * SMOKE_FORCE_FAILURE=1 makes them fail on purpose: the drill that proves a
 * failing smoke test rolls the release back (M10's exit criteria).
 */
test.skip(E2E_TARGET !== "deployed", "Runs against a deployed environment");

test("is not asked to fail (the rollback drill)", () => {
  expect(
    process.env.SMOKE_FORCE_FAILURE ?? "",
    "SMOKE_FORCE_FAILURE=1 fails the smoke tests on purpose",
  ).not.toBe("1");
});

test("the API is ready: database and Valkey answer", async ({ request }) => {
  const response = await request.get("/api/v1/health/ready");

  expect(response.status()).toBe(200);
});

test("pages are served over HTTPS with the security headers", async ({
  page,
}) => {
  const response = await page.goto("/sign-in");

  expect(response?.status()).toBe(200);
  expect(new URL(page.url()).protocol).toBe("https:");
  const headers = response?.headers() ?? {};
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("plain HTTP redirects to HTTPS", async ({ request, baseURL }) => {
  // The same host on port 80, unless DEPLOYED_HTTP_URL says otherwise (the
  // local stack's HTTP port, when these tests are tried there).
  const http = new URL(process.env.DEPLOYED_HTTP_URL ?? baseURL ?? "");
  http.protocol = "http:";
  const response = await request.get(new URL("/sign-in", http).toString(), {
    maxRedirects: 0,
  });

  expect([301, 308]).toContain(response.status());
  expect(response.headers().location).toMatch(/^https:\/\//);
});

test("refuses the methods no page or API uses", async ({ request }) => {
  const response = await request.fetch("/sign-in", { method: "TRACE" });

  expect(response.status()).toBe(405);
});

test("a visitor can try the demo, when it is on", async ({ page }) => {
  await page.goto("/sign-in");
  const demo = page.getByRole("button", { name: "Try the demo" });
  test.skip((await demo.count()) === 0, "Demo mode is off here");

  await demo.click();

  await expect(
    page.getByRole("heading", { name: "Events", exact: true }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByText("Autumn product launch", { exact: true }),
  ).toBeVisible();
});

/**
 * The demo shows what GoLiveBoard records: its event from last week has a
 * report with an audience (independent review, December 2026: a richer
 * seed had been deployed, and the live report still showed zeros until the
 * next nightly reset). A deploy with a new seed resets the demo once, in
 * the background, so this waits for it.
 */
test("the demo's event from last week has a report worth reading", async ({
  request,
  baseURL,
}) => {
  const signIn = await request.post("/api/v1/auth/demo", {
    headers: { origin: new URL(baseURL ?? "").origin },
  });
  expect(signIn.status()).toBe(204);

  const audience = async () => {
    const events = (await (
      await request.get("/api/v1/events?limit=100")
    ).json()) as { items: { id: string; status: string }[] };
    const completed = events.items.find(({ status }) => status === "COMPLETED");
    if (completed === undefined) {
      return 0;
    }
    const report = (await (
      await request.get(`/api/v1/events/${completed.id}/report`)
    ).json()) as { funnel: { registered: number; attended: number } };
    return Math.min(report.funnel.registered, report.funnel.attended);
  };
  await expect.poll(audience, { timeout: 60_000 }).toBeGreaterThan(0);
});
