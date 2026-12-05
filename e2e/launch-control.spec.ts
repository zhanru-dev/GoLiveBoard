import type { Page } from "@playwright/test";

import { openEvent } from "./api.js";
import { expect, openAllSettings, SIGNED_IN_MS, test } from "./fixtures.js";

const PASSWORD = "correct horse battery staple";

/**
 * Launch Control's default page on a phone, in CSS pixels: over 6,000
 * with every section open, about 2,300 with the task first.
 */
const MOST_PHONE_HEIGHT = 3000;
const unique = () =>
  `${String(Date.now())}-${String(Math.floor(Math.random() * 1e6))}`;

/** A real 1×1 PNG, so storage and the API's checks see a genuine image. */
const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

function watchCsp(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      message.text().includes("Content Security Policy")
    ) {
      violations.push(message.text());
    }
  });
  return violations;
}

/**
 * The stream check cannot pass here: the SSRF rules refuse every address a
 * local test stream could have, so the test proves that while this blocker
 * is left, Launch Control offers no way to mark the event ready. The stream check itself is covered by the
 * API's integration tests against a controllable HTTPS stream.
 */
test("a Manager prepares an event in Launch Control until only the stream blocks it", async ({
  page,
}) => {
  const violations = watchCsp(page);

  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Ada Lovelace");
  await page.getByLabel("Email address").fill(`launch-${unique()}@example.com`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Events" })).toBeVisible({
    timeout: SIGNED_IN_MS,
  });
  await expect(page.getByText("No events yet.")).toBeVisible();

  // Create the event; it opens in Launch Control.
  await page.getByRole("link", { name: "New event" }).click();
  await expect(page.getByRole("heading", { name: "New event" })).toBeVisible();
  // Exact: "Title" would also match the list's "Search titles" field.
  await page.getByLabel("Title", { exact: true }).fill("Autumn product launch");
  await page.getByLabel("Description").fill("Our biggest release of the year.");
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(
    page.getByRole("heading", { name: "Autumn product launch" }),
  ).toBeVisible();
  const readiness = page.getByRole("complementary", { name: "Readiness" });
  await expect(
    readiness.getByText("No access policy has been set."),
  ).toBeVisible();

  // The current task card leads: first, start preparing the event.
  const now = page.getByRole("region", { name: "What to do now" });
  const step = now
    .getByRole("list", { name: "Preparation steps" })
    .locator('[aria-current="step"]');
  await expect(now).toContainText("Start preparing the event");
  await now.getByRole("button", { name: "Start configuring" }).click();
  // Then who may attend, with that form in the card.
  await expect(step).toContainText("Decide who can attend");
  await expect(now.getByLabel("Privacy notice version")).toBeVisible();

  // A critical task, completed, in the runbook under All settings.
  await openAllSettings(page);
  await page.getByLabel("New task").fill("Rehearse the opening");
  await page.getByLabel("Critical").check();
  await page.getByRole("button", { name: "Add task" }).click();
  const done = page.getByRole("checkbox", {
    name: "Rehearse the opening done",
  });
  // The box is controlled by the saved task, so it ticks a moment later.
  await done.click();
  await expect(done).toBeChecked();
  await expect(
    readiness.getByText("All 1 critical tasks are done."),
  ).toBeVisible();

  // Who may register.
  await now.getByLabel("Privacy notice version").fill("2026-11");
  await now.getByRole("button", { name: "Set access policy" }).click();
  await expect(
    readiness.getByText("Access policy set: anyone can register."),
  ).toBeVisible();
  // The card moves on to the stream.
  await expect(step).toContainText("Confirm the video stream");
  await expect(now.getByLabel("HLS playback URL")).toBeVisible();

  // The holding slate goes from the browser straight to object storage.
  await page.getByLabel("Upload an image").setInputFiles({
    name: "slate.png",
    mimeType: "image/png",
    buffer: ONE_PIXEL_PNG,
  });
  const slate = page.getByRole("img", { name: "Current holding slate" });
  await expect(slate).toBeVisible();
  // Loaded, not just present: storage served it and the CSP allowed it.
  await expect(slate).toHaveJSProperty("naturalWidth", 1);
  await expect(
    readiness.getByText("A holding slate has been uploaded."),
  ).toBeVisible();

  // Only the stream blocks the event now, so nothing offers marking it
  // ready: not the card, and not the other actions (the API's refusal is
  // covered by its integration tests).
  await expect(
    readiness.getByText("1 hard blocker must be resolved", { exact: false }),
  ).toBeVisible();
  await expect(step).toContainText("Confirm the video stream");
  await page.getByRole("button", { name: "More actions" }).click();
  await expect(
    page.getByRole("group", { name: "Other changes of status" }),
  ).toContainText("Cancel event");
  await expect(page.getByRole("button", { name: "Mark ready" })).toHaveCount(0);

  // The event is listed with its status.
  await page.getByRole("link", { name: "All events" }).click();
  await expect(
    page.getByRole("link", { name: "Autumn product launch" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "Configuring" })).toBeVisible();

  expect(violations).toEqual([]);
});

/**
 * Independent review, December 2026: below the current task every section
 * was open, and a phone page ran past 6,000 pixels. Now the task comes
 * first and the settings wait under All settings.
 */
test("on a phone, Launch Control shows the task, not every setting", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto(`/events/${event.id}`);

  await expect(
    page.getByRole("region", { name: "What to do now" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Runbook" })).toHaveCount(0);
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  expect(height).toBeLessThan(MOST_PHONE_HEIGHT);
});
