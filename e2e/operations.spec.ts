import { readFile } from "node:fs/promises";

import { call, openEvent } from "./api.js";
import { expect, test } from "./fixtures.js";
import { E2E_TARGET } from "./target.js";

/**
 * Milestone 7 in a browser: the operations room's server-sent events
 * through the proxy (which must pass them on at once, not buffer or
 * compress them), the audit trail, the integrations screen and the report.
 */
test("the operations room follows a status change within seconds, through the proxy", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.goto(`/events/${event.id}`);
  await page
    .getByRole("navigation", { name: "Event pages" })
    .getByRole("link", { name: "Operations room" })
    .click();

  await expect(
    page.getByRole("heading", { name: `Operations room: ${event.title}` }),
  ).toBeVisible();
  await expect(page.getByRole("status", { name: "Connection" })).toHaveText(
    "Live",
  );
  await expect(page.getByText("Configuring", { exact: true })).toBeVisible();

  // Changed elsewhere: the stream brings it, no reload.
  await call(page.request, "post", `/events/${event.id}/transitions`, {
    to: "CANCELLED",
  });

  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible({
    timeout: 5_000,
  });
  await expect(page.getByText("Configuring → Cancelled")).toBeVisible();
  await expect(page.getByRole("status", { name: "Connection" })).toHaveText(
    "Live",
  );
});

test("the operations room puts chat, questions and polls beside what attendees see", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/events/${event.id}`);
  await page
    .getByRole("navigation", { name: "Event pages" })
    .getByRole("link", { name: "Operations room" })
    .click();
  await page.waitForURL(`**/events/${event.id}/live`);
  // Loaded as a document, so its own policy lets the stream play: one
  // reached in place keeps Launch Control's (the real-live run, December
  // 2026).
  expect(
    await page.evaluate(
      () => performance.getEntriesByType("navigation")[0]?.name,
    ),
  ).toMatch(new RegExp(`/events/${event.id}/live$`));

  const picture = page.getByRole("region", { name: "What attendees see" });
  const desk = page.getByRole("complementary", {
    name: "Chat, questions and polls",
  });
  await expect(desk.getByRole("tab", { name: /^Chat/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  // Beside the picture, not under it (the owner's walkthrough, December 2026).
  const left = await picture.boundingBox();
  const right = await desk.boundingBox();
  if (left === null || right === null) {
    throw new Error("The picture and the desk are both on the page.");
  }
  expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
  expect(right.y).toBeLessThan(left.y + left.height);
  // From where it starts down to the screen's bottom: all of it on screen,
  // its message box included, on any desktop, without scrolling (the
  // owner's newcomer test, 8 December 2026: the box was 120 to 140 px
  // below the bottom of every screen).
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    // Both bounds in one poll: the desk fits itself to the screen after a
    // resize, so a box measured on the way there can pass the first bound
    // alone (it failed that way once on CI, 14 December).
    await expect
      .poll(async () => {
        const bottom = await desk.evaluate(
          (element) => element.getBoundingClientRect().bottom,
        );
        return bottom > height - 20 && bottom <= height - 15
          ? "fits"
          : `bottom at ${String(bottom)}`;
      })
      .toBe("fits");
  }

  // On a phone, right after the picture and before the figures. Measured
  // once the new width is laid out: right after the resize the boxes can
  // still be the desktop's (it failed once that way on CI, 14 December).
  await page.setViewportSize({ width: 390, height: 844 });
  const figures = page.getByRole("region", { name: "Figures" });
  await expect
    .poll(async () => {
      const [top, middle, bottom] = await Promise.all([
        picture.boundingBox(),
        desk.boundingBox(),
        figures.boundingBox(),
      ]);
      if (top === null || middle === null || bottom === null) {
        return "missing";
      }
      return middle.y >= top.y + top.height &&
        bottom.y >= middle.y + middle.height
        ? "in order"
        : "out of order";
    })
    .toBe("in order");

  // Moderated from there.
  await desk.getByRole("tab", { name: /^Q&A/ }).click();
  await desk.getByRole("checkbox", { name: /wait for approval/ }).check();
  await expect(
    desk.getByRole("checkbox", { name: /wait for approval/ }),
  ).toBeChecked();
});

test("the audit trail shows an event's actions from its Launch Control", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.goto(`/events/${event.id}`);

  await page
    .getByRole("navigation", { name: "Event pages" })
    .getByRole("link", { name: "Audit trail" })
    .click();

  // A page of the event: its tabs and title stay (the owner's newcomer
  // test, 8 December 2026: the workspace's trail had neither).
  await page.waitForURL(`**/events/${event.id}/audit`);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: `Audit trail: ${event.title}`,
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Event pages" })
      .getByRole("link", { name: /Audit trail/ }),
  ).toHaveAttribute("aria-current", "page");
  // Newest first: openEvent created it, set its policy, then moved it.
  await expect(
    page.getByRole("cell", { name: /^(event|access_policy)\./ }),
  ).toHaveText([
    "event.transitioned",
    "access_policy.updated",
    "event.created",
  ]);
  await expect(
    page.getByRole("cell", { name: "status: DRAFT → CONFIGURING" }),
  ).toBeVisible();

  // A link to the workspace's trail for the event, made before, lands there.
  await page.goto(`/audit?eventId=${event.id}`);
  await page.waitForURL(`**/events/${event.id}/audit`);
});

test("an Owner's integrations screen refuses a receiver on a private address", async ({
  page,
}) => {
  await openEvent(page.request);
  await page.goto("/events");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Integrations" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Integrations" }),
  ).toBeVisible();
  await expect(page.getByText("No endpoints yet.")).toBeVisible();

  await page.getByLabel("Receiver URL").fill("https://10.0.0.7/hooks");
  await page.getByLabel(/An event completes/).check();
  await page.getByRole("button", { name: "Add endpoint" }).click();

  // The API's refusal, not the field's hint (which also says "public").
  await expect(
    page.getByText(
      "10.0.0.7 resolves to an address that is not on the public internet",
    ),
  ).toBeVisible();
  await expect(page.getByLabel("Receiver URL")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByText("No endpoints yet.")).toBeVisible();
});

test("a demo visitor reads the completed event's report and downloads it", async ({
  page,
}) => {
  test.skip(E2E_TARGET !== "stack", "The demo runs in the stack");
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.getByRole("link", { name: "Customer conference" }).click();
  await page
    .getByRole("navigation", { name: "Event pages" })
    .getByRole("link", { name: "Report" })
    .click();

  await expect(
    page.getByRole("heading", { name: "Report: Customer conference" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: "Viewers per minute, with incidents shaded",
    }),
  ).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    /^report-customer-conference-.+\.csv$/,
  );
  const csv = await readFile(await file.path(), "utf8");
  expect(csv.split("\r\n").slice(0, 2)).toEqual([
    "metric,value",
    "event,Customer conference",
  ]);
});
