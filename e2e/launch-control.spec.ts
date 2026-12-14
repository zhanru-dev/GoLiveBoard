import type { Page } from "@playwright/test";

import { call, draftEvent, openEvent } from "./api.js";
import { expect, openSetting, SIGNED_IN_MS, test } from "./fixtures.js";

const PASSWORD = "correct horse battery staple";

/**
 * Launch Control's default page on a phone, in CSS pixels: over 6,000
 * with every section open, about 2,300 with the task first.
 */
const MOST_PHONE_HEIGHT = 3000;

test("retrying a failed task lookup restores the current action", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  const path = `**/api/v1/events/${event.id}/readiness`;
  await page.route(path, (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        title: "Temporarily unavailable",
        status: 503,
        code: "UNAVAILABLE",
      }),
    }),
  );
  await page.goto(`/events/${event.id}`);
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark ready" })).toHaveCount(0);
  await page.unroute(path);
  await retry.click();
  await expect(
    page.getByRole("heading", { name: "Confirm the video stream" }),
  ).toBeVisible();
});

test("preparation shows the score, event destinations and a keyboard path to other actions", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.goto(`/events/${event.id}`);
  const destinations = page.getByRole("navigation", { name: "Event pages" });
  await expect(
    destinations.getByRole("link", { name: "Operations room" }),
  ).toBeVisible();
  const score = page.getByRole("complementary", { name: "Readiness score" });
  await score.getByRole("button", { name: /Scoring details/ }).click();
  await expect(score.getByRole("list", { name: "Criteria" })).toBeVisible();

  const more = page.getByRole("button", { name: "More actions" });
  await more.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const options = page.getByRole("group", { name: "Other changes of status" });
  await expect(options.getByRole("button").first()).toBeFocused();
  const cancel = options.getByRole("button", { name: "Cancel event" });
  await cancel.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(cancel).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(destinations).toBeHidden();
  const menu = page.getByRole("button", { name: "Event pages" });
  await menu.click();
  await expect(destinations).toBeVisible();
  await menu.click();
  await expect(destinations).toBeHidden();
});

test("an organiser can ask for the video link without losing their draft", async ({
  page,
  context,
}) => {
  const event = await openEvent(page.request);
  await page.goto(`/events/${event.id}`);
  const task = page.getByRole("region", { name: "What to do now" });
  const link = task.getByLabel("Video playback link");
  await link.fill("https://video.northwind.example/draft.m3u8");
  await task.getByText("Where do I get this link?").click();
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
  await task.getByRole("button", { name: "Copy request" }).click();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain(event.title);
  expect(message).toContain("HLS playback link");
  expect(message).not.toContain("draft.m3u8");
  await expect(link).toHaveValue("https://video.northwind.example/draft.m3u8");
});

test("a colleague can finish registration rules while my draft stays readable", async ({
  page,
  context,
}) => {
  await openEvent(page.request);
  const result = await call(page.request, "post", "/events", {
    title: "Two-tab briefing",
    description: "Draft protection",
    timeZone: "Europe/London",
    startsAt: "2027-03-01T18:00:00Z",
    endsAt: "2027-03-01T19:00:00Z",
  });
  const event = (await result.json()) as { id: string };
  await call(page.request, "post", `/events/${event.id}/transitions`, {
    to: "CONFIGURING",
  });
  const path = `/events/${event.id}`;
  await page.goto(path);
  await page.getByRole("radio", { name: "Only these email domains" }).check();
  const field = page.getByLabel("Allowed email domains");
  await field.fill("northwind.example");
  const colleague = await context.newPage();
  await colleague.goto(path);
  await colleague.getByRole("radio", { name: "Invitation only" }).check();
  await colleague
    .getByRole("button", { name: "Save registration rules" })
    .click();
  await expect(
    colleague.getByRole("heading", { name: "Confirm the video stream" }),
  ).toBeVisible();
  await page.bringToFront();
  const discard = page.getByRole("button", {
    name: "Discard it and show the latest",
  });
  await expect(discard).toBeVisible({ timeout: 20_000 });
  await expect(field).toHaveValue("northwind.example");
  await expect(
    page.getByRole("button", { name: "Save registration rules" }),
  ).toBeDisabled();
  await discard.click();
  await expect(
    page.getByRole("heading", { name: "Confirm the video stream" }),
  ).toBeVisible();
  const policy = await page.request.get(
    `/api/v1/events/${event.id}/access-policy`,
  );
  expect(await policy.json()).toMatchObject({ mode: "INVITE_ONLY" });
});
const unique = () =>
  `${String(Date.now())}-${String(Math.floor(Math.random() * 1e6))}`;

/** A real 1×1 PNG, so storage and the API's checks see a genuine image. */
const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test("a storage failure keeps the file, and retrying confirmation does not send it twice", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.goto(`/events/${event.id}`);
  await page
    .getByRole("navigation", { name: "Preparation steps" })
    .getByRole("button", { name: /^Add the image attendees see/ })
    .click();
  const editor = page.getByRole("region", {
    name: "Add the image attendees see before the start",
  });
  let sends = 0;
  let confirmations = 0;
  await page.route("**/*", async (route) => {
    const { origin } = new URL(route.request().url());
    if (
      route.request().method() === "PUT" &&
      origin !== new URL(page.url()).origin
    ) {
      sends++;
      if (sends === 1) return route.abort("connectionfailed");
    }
    return route.continue();
  });
  await page.route("**/api/v1/assets/*/complete", (route) => {
    confirmations++;
    return confirmations === 1
      ? route.fulfill({ status: 503 })
      : route.continue();
  });
  const chooser = page.waitForEvent("filechooser");
  await editor.getByText("Upload an image", { exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "opening.png",
    mimeType: "image/png",
    buffer: ONE_PIXEL_PNG,
  });
  await expect(editor.getByRole("alert")).toContainText(
    "Could not reach image storage",
  );
  await expect(editor.getByRole("status")).toContainText("opening.png");
  const retry = editor.getByRole("button", { name: "Retry upload" });
  await retry.click();
  await expect(editor.getByRole("alert")).toContainText(
    "checking the uploaded image",
  );
  await retry.click();
  await expect(
    editor.getByRole("img", { name: "Current holding slate" }),
  ).toHaveJSProperty("naturalWidth", 1);
  expect(sends).toBe(2);
  expect(confirmations).toBe(2);
});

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
  await expect(
    page.getByRole("heading", { name: "Events", exact: true }),
  ).toBeVisible({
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
  // The score and the draft's move are in the first view, above the work,
  // as at every later stage (the design package's readiness card); the
  // criteria wait behind Scoring details.
  const readiness = page.getByRole("complementary", { name: "Readiness" });
  await expect(readiness).toBeInViewport({ ratio: 1 });
  await expect(readiness.getByRole("listitem")).toHaveCount(0);
  await expect(
    readiness.getByRole("button", { name: "Start configuring" }),
  ).toBeVisible();
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(readiness).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("button", { name: "Start configuring" }),
    ).toBeInViewport({ ratio: 1 });
  }
  await readiness
    .getByRole("button", { name: /^Show scoring details$/i })
    .click();
  await expect(
    readiness.getByText("No access policy has been set."),
  ).toBeVisible();
  await readiness
    .getByRole("button", { name: /^Hide scoring details$/i })
    .click();
  await expect(
    readiness.getByText("No access policy has been set."),
  ).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });

  // The current task card leads: first, start preparing the event.
  const now = page.getByRole("region", { name: "What to do now" });
  const steps = page.getByRole("navigation", { name: "Preparation steps" });
  const step = steps.locator('[aria-current="step"]');
  await expect(now).toContainText("Start preparing the event");
  await readiness.getByRole("button", { name: "Start configuring" }).click();
  // Then who may attend, with that form in the card.
  await expect(step).toContainText("Decide who can attend");
  await expect(
    now.getByRole("radio", { name: "Anyone can register" }),
  ).toBeVisible();

  // A critical task, completed, in the checklist among the settings.
  await openSetting(page, "Checklist");
  await page.getByLabel("New check").fill("Rehearse the opening");
  await page.getByLabel("Critical").check();
  await page.getByRole("button", { name: "Add task" }).click();
  const done = page.getByRole("checkbox", {
    name: "Rehearse the opening done",
  });
  // The box is controlled by the saved task, so it ticks a moment later.
  await done.click();
  await expect(done).toBeChecked();
  await readiness
    .getByRole("button", { name: /^Show scoring details$/i })
    .click();
  await expect(
    readiness.getByText("All 1 critical checks are ticked."),
  ).toBeVisible();

  // Who may register: back to the current task, where the form waits.
  // The privacy notice version has a default: choosing is enough.
  await page.getByRole("button", { name: "Back to what to do now" }).click();
  await now.getByRole("button", { name: "Save registration rules" }).click();
  await expect(
    readiness.getByText("Access policy set: anyone can register."),
  ).toBeVisible();
  // The card moves on to the stream.
  await expect(step).toContainText("Confirm the video stream");
  await expect(now.getByLabel("Video playback link")).toBeVisible();

  // The holding slate, a step opened from the list, goes from the browser
  // straight to object storage.
  await steps
    .getByRole("button", { name: /^Add the image attendees see/ })
    .click();
  await page
    .getByRole("region", {
      name: "Add the image attendees see before the start",
    })
    .getByLabel("Upload an image")
    .setInputFiles({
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
    readiness.getByText("1 blocking check", { exact: true }),
  ).toBeVisible();
  await expect(step).toContainText("Confirm the video stream");

  // Every step is a click away (the owner's walkthrough, December 2026): a
  // finished one opens in the editor, with the way back at its top.
  await steps.getByRole("button", { name: /^Decide who can attend/ }).click();
  const access = page.getByRole("region", { name: "Decide who can attend" });
  await expect(
    access.getByRole("radio", { name: "Anyone can register" }),
  ).toBeChecked();
  await expect(now).toBeHidden();
  await access
    .getByRole("button", {
      name: "Back to the current step: Confirm the video stream",
    })
    .click();
  await expect(
    now.getByRole("heading", { name: "Confirm the video stream" }),
  ).toBeFocused();
  // A locked step says in the list what it needs, and leaves the editor be.
  await steps.getByRole("button", { name: /^Mark the event ready/ }).click();
  await expect(steps).toContainText("Confirm the video stream (current step)");
  await expect(now.getByLabel("Video playback link")).toBeVisible();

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
 * was open, and a phone page ran past 6,000 pixels. Now the score card and
 * the folded rail come first, then the task; the settings wait in the rail.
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
  await expect(page.getByRole("heading", { name: "Checklist" })).toHaveCount(0);
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  // The way to every step and setting is in the first view; the task's
  // form follows the score (the design package's order).
  await expect(
    page.getByRole("button", { name: /^Step \d+ of \d+: / }),
  ).toBeInViewport();
  await expect(
    page
      .getByRole("region", { name: "What to do now" })
      .getByLabel("Video playback link"),
  ).toBeVisible();
  expect(height).toBeLessThan(MOST_PHONE_HEIGHT);
});

/**
 * The owner's walkthrough, December 2026: from the draft to the first step
 * and on, the page was laid out again each time, and what to do moved.
 * Now the steps and the card keep their place.
 */
test("the steps and the card keep their place from one step to the next", async ({
  page,
}) => {
  const event = await draftEvent(page.request);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`/events/${event.id}`);
  const now = page.getByRole("region", { name: "What to do now" });
  const steps = page.getByRole("navigation", { name: "Preparation steps" });
  // Where they are on the page, not in the window: clicking a button
  // lower down scrolls the window first.
  const where = async () => {
    const [card, list, scrolled] = await Promise.all([
      now.boundingBox(),
      steps.boundingBox(),
      page.evaluate(() => window.scrollY),
    ]);
    return {
      card: [card?.x, (card?.y ?? 0) + scrolled, card?.width],
      steps: [list?.x, (list?.y ?? 0) + scrolled, list?.width],
    };
  };

  const start = page
    .getByRole("complementary", { name: "Readiness" })
    .getByRole("button", { name: "Start configuring" });
  await expect(start).toBeVisible();
  const draft = await where();
  // Side by side: the steps on the left, the card beside them, their tops
  // level (the list sits inside the rail's 1 px border).
  expect(draft.steps[0]).toBeLessThan(draft.card[0] ?? 0);
  expect(
    Math.abs((draft.steps[1] ?? 0) - (draft.card[1] ?? 0)),
  ).toBeLessThanOrEqual(2);

  await start.click();
  await expect(
    now.getByRole("heading", { name: "Decide who can attend" }),
  ).toBeVisible();
  expect(await where()).toEqual(draft);

  await now.getByRole("button", { name: "Save registration rules" }).click();
  await expect(
    now.getByRole("heading", { name: "Confirm the video stream" }),
  ).toBeVisible();
  expect(await where()).toEqual(draft);
});
