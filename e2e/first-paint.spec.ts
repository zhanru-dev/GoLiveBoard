import { openEvent } from "./api.js";
import { expect, test } from "./fixtures.js";

/**
 * Moving to the audit trail shows its heading at once, even while its code
 * is still on the way. It reads the query string, so it sits in a Suspense
 * boundary; with no fallback, the main area went blank until the code
 * arrived, which reads as a broken page (found in an independent review).
 * Scripts are held back here, as a slow network would.
 */
test("the audit trail shows its heading while its code loads", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.goto(`/events/${event.id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: event.title }),
  ).toBeVisible();
  await page.getByText("Event pages and timeline", { exact: true }).click();
  const { promise: held, resolve: release } =
    Promise.withResolvers<undefined>();
  await page.route("**/_next/static/chunks/**", async (route) => {
    await held;
    await route.continue();
  });

  await page.locator(`a[href="/audit?eventId=${event.id}"]`).click();

  await expect(
    page
      .locator("main")
      .getByRole("heading", { level: 1, name: "Audit trail" }),
  ).toBeVisible();
  release(undefined);
  await expect(page.getByRole("form", { name: "Filters" })).toBeVisible();
});
