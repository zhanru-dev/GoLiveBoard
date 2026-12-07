import { call, PASSWORD, unique } from "./api.js";
import { expect, test } from "./fixtures.js";

test("a signed-in person changes their password from their account (FR-AUTH-6)", async ({
  page,
}) => {
  const email = `owner-${unique()}@example.com`;
  await call(page.request, "post", "/auth/sign-up", {
    name: "Ada Lovelace",
    email,
    password: PASSWORD,
  });
  await call(page.request, "post", "/auth/sign-in", {
    email,
    password: PASSWORD,
  });

  await page.goto("/events");
  await page.getByRole("button", { name: "Ada Lovelace", exact: true }).click();
  await page.getByRole("menuitem", { name: "Account" }).click();
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password").fill("a brand new passphrase");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Your password has been changed",
  );

  // This session stays; the new password signs in, the old one no longer.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();
  const origin = { Origin: new URL(page.url()).origin };
  const old = await page.request.post("/api/v1/auth/sign-in", {
    data: { email, password: PASSWORD },
    headers: origin,
  });
  expect(old.status()).toBe(401);
  const fresh = await page.request.post("/api/v1/auth/sign-in", {
    data: { email, password: "a brand new passphrase" },
    headers: origin,
  });
  expect(fresh.status()).toBe(204);
});
