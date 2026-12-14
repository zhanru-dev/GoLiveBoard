/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import { call, openEvent, unique } from "./api.js";
import { expect, test } from "./fixtures.js";
import { latestEmailTo, linkIn } from "./mailpit.js";

/**
 * Two WCAG 2.2 AA criteria axe does not check:
 * - **1.4.10 Reflow:** at 320 CSS pixels wide (a 1280 px screen zoomed to
 *   400%), nothing scrolls sideways except content that needs two
 *   dimensions (tables keep their own scroll region).
 * - **2.5.8 Target Size (Minimum):** every target is at least 24 × 24 CSS
 *   pixels, or the 24 px circle around it touches no other target or
 *   circle. Links inside a sentence, and controls the browser sizes itself,
 *   are exempt.
 */
async function layoutProblems(page: Page, path: string, shows?: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // What loads after the heading and could widen the page.
  if (shows !== undefined) {
    await expect(page.getByText(shows).first()).toBeVisible();
  }
  return page.evaluate(() => {
    const problems: string[] = [];
    const root = document.scrollingElement ?? document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      problems.push(
        `scrolls sideways: ${String(root.scrollWidth)} px in ${String(root.clientWidth)} px`,
      );
    }
    const selector =
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="checkbox"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
    const describe = (element: Element) =>
      `${element.tagName.toLowerCase()} "${(element.getAttribute("aria-label") ?? element.textContent).trim().slice(0, 40)}"`;
    // Only what is drawn: Chromium still gives a box to what a closed
    // <details> holds (the sample streams' buttons), laid over what
    // follows it.
    const targets = [...document.querySelectorAll(selector)]
      .filter((element) => element instanceof HTMLElement)
      .filter((element) => element.checkVisibility())
      .map((element) => ({ element, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.height > 0);
    const exempt = (element: HTMLElement) => {
      // A link in a sentence: its size is the text's.
      if (
        element.tagName === "A" &&
        getComputedStyle(element).display === "inline"
      ) {
        return true;
      }
      // A checkbox or radio button as the browser draws it.
      return (
        element instanceof HTMLInputElement &&
        (element.type === "checkbox" || element.type === "radio") &&
        getComputedStyle(element).appearance !== "none"
      );
    };
    const small = targets.filter(
      ({ element, box }) =>
        (box.width < 24 || box.height < 24) && !exempt(element),
    );
    const centre = (box: DOMRect) => ({
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
    });
    // The distance from a point to a rectangle (0 inside it).
    const distance = (point: { x: number; y: number }, box: DOMRect) =>
      Math.hypot(
        Math.max(box.left - point.x, 0, point.x - box.right),
        Math.max(box.top - point.y, 0, point.y - box.bottom),
      );
    for (const { element, box } of small) {
      const here = centre(box);
      const crowded =
        targets.some(
          (other) =>
            other.element !== element &&
            !other.element.contains(element) &&
            !element.contains(other.element) &&
            distance(here, other.box) < 12,
        ) ||
        small.some(
          (other) =>
            other.element !== element &&
            Math.hypot(
              here.x - centre(other.box).x,
              here.y - centre(other.box).y,
            ) < 24,
        );
      if (crowded) {
        problems.push(
          `target ${describe(element)} is ${String(Math.round(box.width))} × ${String(Math.round(box.height))} px, too close to another`,
        );
      }
    }
    return problems;
  });
}

/**
 * Fields side by side whose labels or boxes do not line up: a field with a
 * hint beside one without stretched the shorter one's rows (the owner's
 * newcomer test, 8 December 2026: Time zone 24 px below Expected
 * attendance, Assigned to 14 px below Due).
 */
async function misalignedFields(page: Page, path: string, shows: string) {
  await page.goto(path);
  await expect(page.getByLabel(shows).first()).toBeVisible();
  return page.evaluate(() => {
    const fields = [...document.querySelectorAll("label[for]")].flatMap(
      (label) => {
        const control = document.getElementById(
          label.getAttribute("for") ?? "",
        );
        const field = label.parentElement;
        const row = field?.parentElement;
        if (
          control === null ||
          field === null ||
          row === null ||
          row === undefined ||
          control.getClientRects().length === 0 ||
          (control instanceof HTMLInputElement &&
            (control.type === "checkbox" || control.type === "radio"))
        ) {
          return [];
        }
        return [{ label, control, field, row }];
      },
    );
    const problems: string[] = [];
    const top = (element: Element) =>
      Math.round(element.getBoundingClientRect().top);
    for (const one of fields) {
      for (const other of fields) {
        // Each pair once: side by side in one grid row.
        if (
          one === other ||
          one.row !== other.row ||
          top(one.field) !== top(other.field) ||
          one.field.getBoundingClientRect().left >=
            other.field.getBoundingClientRect().left
        ) {
          continue;
        }
        const name = `${one.label.textContent} and ${other.label.textContent}`;
        if (Math.abs(top(one.label) - top(other.label)) > 1) {
          problems.push(
            `${name}: labels ${String(Math.abs(top(one.label) - top(other.label)))} px apart`,
          );
        }
        if (Math.abs(top(one.control) - top(other.control)) > 1) {
          problems.push(
            `${name}: boxes ${String(Math.abs(top(one.control) - top(other.control)))} px apart`,
          );
        }
      }
    }
    return problems;
  });
}

test.describe("fields side by side line up", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("in the event form, the checklist and the team invitation", async ({
    page,
  }) => {
    const event = await openEvent(page.request);
    const found: Record<string, string[]> = {};
    for (const [path, shows] of [
      ["/events/new", "Expected attendance"],
      [`/events/${event.id}#details`, "Expected attendance"],
      [`/events/${event.id}#runbook`, "Assigned to"],
      ["/settings/team", "Email address"],
    ] as const) {
      const problems = await misalignedFields(page, path, shows);
      if (problems.length > 0) {
        found[path] = problems;
      }
    }

    expect(found).toEqual({});
  });
});

/**
 * The first-use report, December 2026: on a 390 px phone the operations
 * room's heading was 645 px down, under the workspace's navigation and the
 * event's tabs with their descriptions. Launch Control already kept the
 * navigation behind Menu; now every page of an event does.
 */
test("on a phone, an event's pages keep the navigation out of the way", async ({
  page,
}) => {
  const event = await openEvent(page.request);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    `/events/${event.id}/report`,
    `/events/${event.id}/audit`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const main = page.getByRole("navigation", { name: "Main" });
    await expect(main).toBeHidden();
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(main.getByRole("link", { name: "Events" })).toBeVisible();
  }

  // The operations room is a room of its own (the design package's): no
  // workspace navigation at all, its own way back, its heading in view.
  await page.goto(`/events/${event.id}/live`);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Launch Control" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Exit room" })).toBeVisible();

  // The tabs keep their titles; what each is for waits for a wider screen.
  await page.goto(`/events/${event.id}/audit`);
  const tabs = page.getByRole("navigation", { name: "Event pages" });
  await expect(
    tabs.getByRole("link", { name: "Operations room" }),
  ).toBeVisible();
  await expect(tabs.getByText("Run it live")).toBeHidden();
  await expect(tabs.getByText("Once the event has ended")).toBeVisible();
});

test.describe("reflow and target size at 320 CSS pixels (NFR-6)", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("pages without a session", async ({ page, browser }) => {
    test.setTimeout(90_000);
    const event = await openEvent(page.request);
    const visitor = await (
      await browser.newContext({
        viewport: { width: 320, height: 640 },
      })
    ).newPage();
    const found: Record<string, string[]> = {};
    for (const path of [
      "/sign-in",
      "/sign-up",
      "/forgot-password",
      "/how-its-built",
      `/e/${event.slug}`,
    ]) {
      const problems = await layoutProblems(visitor, path);
      if (problems.length > 0) {
        found[path] = problems;
      }
    }

    expect(found).toEqual({});
  });

  test("pages of the signed-in app", async ({ page }) => {
    test.setTimeout(90_000);
    const event = await openEvent(page.request);
    // A runbook: a task row (checkbox, title, badge, four buttons) is wider
    // than a phone, and must wrap rather than widen the page.
    for (const [title, isCritical] of [
      ["Check the speakers' microphones", true],
      ["Brief the Q&A moderators", false],
    ] as const) {
      await call(page.request, "post", `/events/${event.id}/runbook-tasks`, {
        title,
        isCritical,
        dueAt: "2027-03-01T16:00:00Z",
      });
    }
    // Invitation-only: Launch Control then shows its invitation form too.
    const invited = (await (
      await call(page.request, "post", "/events", {
        title: `Invitation only ${unique()}`,
        description: "By invitation.",
        startsAt: "2027-03-01T18:00:00Z",
        endsAt: "2027-03-01T19:00:00Z",
        timeZone: "Europe/London",
      })
    ).json()) as { id: string };
    await call(page.request, "put", `/events/${invited.id}/access-policy`, {
      mode: "INVITE_ONLY",
      allowedDomains: [],
      privacyNoticeVersion: "2026-11",
    });
    const found: Record<string, string[]> = {};
    for (const path of [
      "/events",
      "/events/new",
      `/events/${event.id}`,
      // Launch Control with every section open.
      `/events/${event.id}#runbook`,
      `/events/${invited.id}`,
      `/events/${event.id}/live`,
      `/events/${event.id}/report`,
      "/reports",
      "/audit",
      "/settings/team",
      "/settings/integrations",
    ]) {
      const problems = await layoutProblems(
        page,
        path,
        path === `/events/${event.id}#runbook`
          ? "Check the speakers' microphones"
          : undefined,
      );
      if (problems.length > 0) {
        found[path] = problems;
      }
    }

    expect(found).toEqual({});
  });

  // CI found the folded step list 2 px wider than the page at 320 px: its
  // line kept its full length on Linux's fonts instead of shortening. Here
  // the page is narrower than that line on any font, so it must shorten.
  test("the folded steps shorten their line rather than widen the page", async ({
    page,
  }) => {
    const event = await openEvent(page.request);
    await page.setViewportSize({ width: 240, height: 640 });
    await page.goto(`/events/${event.id}`);
    const fold = page.getByRole("button", {
      name: "Step 2 of 5: Confirm the video stream",
    });
    await expect(fold).toBeVisible();
    const widths = await fold.evaluate((line) => ({
      rail: line.parentElement?.getBoundingClientRect().width ?? 0,
      line: line.getBoundingClientRect().width,
    }));
    expect(widths.line).toBeLessThanOrEqual(widths.rail);
  });

  test("the watch page, for an attendee", async ({ page, browser }) => {
    const event = await openEvent(page.request);
    const visitor = await (
      await browser.newContext({ viewport: { width: 320, height: 640 } })
    ).newPage();
    const email = `narrow-${unique()}@example.com`;
    await visitor.goto(`/e/${event.slug}`);
    await visitor.getByLabel("Name").fill("Grace Hopper");
    await visitor.getByLabel("Email address").fill(email);
    await visitor.getByLabel(/agree to it/).check();
    await visitor.getByRole("button", { name: "Register" }).click();
    await expect(visitor.getByRole("status")).toContainText("Check your inbox");
    await visitor.goto(linkIn(await latestEmailTo(email)));
    await expect(visitor.getByRole("status")).toContainText(
      "You are registered as Grace Hopper",
    );

    expect(await layoutProblems(visitor, `/e/${event.slug}/watch`)).toEqual([]);
  });
});
