import { openEvent } from "./api.js";
import { expect, test } from "./fixtures.js";

/**
 * Pages load without errors in the browser console and without failed
 * requests, as Lighthouse's best-practices audit expects (docs/lighthouse.md).
 * It found a browser asking for /favicon.ico, which did not exist: a page
 * that declares no icon makes browsers guess. Headless Playwright asks for
 * no icon at all, so the icon is checked by hand.
 */
test("public pages load without console errors or failed requests", async ({
  page,
  browser,
}) => {
  const event = await openEvent((await browser.newContext()).request);
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(`console: ${message.text()}`);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      problems.push(`${String(response.status())} ${response.url()}`);
    }
  });

  for (const path of ["/sign-in", `/e/${event.slug}`]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }

  expect(problems).toEqual([]);
  const link = page.locator('link[rel="icon"]');
  await expect(link).toHaveCount(1);
  const icon = await link.getAttribute("href");
  const response = await page.request.get(icon ?? "");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/");
});

/**
 * A new event's own pages, before anything is set: its access policy,
 * holding slate and triage runs do not exist yet, which the API answers with
 * no content rather than 404, so the console stays clean for the person
 * preparing it (the owner's check of the live site, 15 December 2026).
 */
test("a new event's Launch Control and operations room load without failed requests", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(`console: ${message.text()}`);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      problems.push(`${String(response.status())} ${response.url()}`);
    }
  });

  for (const path of [`/events/${event.id}`, `/events/${event.id}/live`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
  }

  expect(problems).toEqual([]);
});
