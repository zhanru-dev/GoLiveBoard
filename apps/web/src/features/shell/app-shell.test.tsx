import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";
import { pathname, router } from "@/testing/setup";

import { AppShell, isCurrent, isEventPage, isRoom } from "./app-shell";

describe("AppShell", () => {
  it("warns that the demo workspace is shared and reset every night", () => {
    const demo = {
      ...OWNER,
      activeWorkspace: {
        ...OWNER.activeWorkspace,
        workspaceName: "Northwind Events (demo)",
        role: "MANAGER" as const,
        isDemo: true,
      },
    };

    renderScreen(<AppShell me={demo}>Content</AppShell>);

    // On every page, short (the design package's "Demo · 03:00 UK"), and
    // whole for a screen reader; the Events page's notice says it in full
    // (DemoNotice, demo-guide.test.tsx).
    expect(screen.getByText("Demo · 03:00 UK")).toBeVisible();
    expect(
      screen.getByText("A shared demo workspace, reset daily at 03:00 UK time"),
    ).toHaveClass("sr-only");
    expect(screen.getByRole("button", { name: "Demo guide" })).toBeVisible();
  });

  it("links to the account from the user's menu, outside the demo (FR-AUTH-6)", async () => {
    const real = renderScreen(<AppShell me={OWNER}>Content</AppShell>);
    await userEvent.click(
      screen.getByRole("button", { name: OWNER.user.name }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Account" }),
    ).toHaveAttribute("href", "/settings/account");
    real.unmount();

    renderScreen(
      <AppShell
        me={{
          ...OWNER,
          activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
        }}
      >
        Content
      </AppShell>,
    );
    await userEvent.click(
      screen.getByRole("button", { name: OWNER.user.name }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Account" })).toBeNull();
  });

  it("links to the invite codes for the platform admin only (FR-ADM-1)", () => {
    const anyone = renderScreen(<AppShell me={OWNER}>Page</AppShell>);
    const main = () => screen.getByRole("navigation", { name: "Main" });
    expect(
      within(main()).queryByRole("link", { name: "Invite codes" }),
    ).toBeNull();
    anyone.unmount();

    renderScreen(
      <AppShell me={{ ...OWNER, platformAdmin: true }}>Page</AppShell>,
    );
    expect(
      within(main()).getByRole("link", { name: "Invite codes" }),
    ).toHaveAttribute("href", "/admin/invites");
  });

  it("shows no such warning in a real workspace", () => {
    renderScreen(<AppShell me={OWNER}>Content</AppShell>);

    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(screen.queryByText("Demo · 03:00 UK")).toBeNull();
    expect(screen.queryByRole("button", { name: "Demo guide" })).toBeNull();
  });

  it("links to Integrations for Owners only, and to the audit trail for all", () => {
    const owner = renderScreen(<AppShell me={OWNER}>Page</AppShell>);
    const main = () => screen.getByRole("navigation", { name: "Main" });
    expect(
      within(main()).getByRole("link", { name: "Integrations" }),
    ).toHaveAttribute("href", "/settings/integrations");
    owner.unmount();

    renderScreen(
      <AppShell
        me={{
          ...OWNER,
          activeWorkspace: { ...OWNER.activeWorkspace, role: "MANAGER" },
        }}
      >
        Page
      </AppShell>,
    );
    expect(
      within(main()).queryByRole("link", { name: "Integrations" }),
    ).toBeNull();
    expect(
      within(main()).getByRole("link", { name: "Audit trail" }),
    ).toHaveAttribute("href", "/audit");
  });

  it("marks the link of the page shown, and of pages below it, but not of look-alikes", () => {
    expect(isCurrent("/events", "/events")).toBe(true);
    expect(isCurrent("/events/0195f0a0/ops", "/events")).toBe(true);
    expect(isCurrent("/eventsx", "/events")).toBe(false);
    expect(isCurrent("/settings/integrations", "/settings/team")).toBe(false);
  });

  it("knows an event's pages, where a phone keeps the navigation behind Menu", () => {
    for (const page of ["", "/live", "/report", "/audit"]) {
      expect(isEventPage(`/events/0195f0a0${page}`)).toBe(true);
    }
    expect(isEventPage("/events")).toBe(false);
    expect(isEventPage("/events/new")).toBe(false);
    expect(isEventPage("/events/0195f0a0/elsewhere")).toBe(false);
    expect(isEventPage("/reports")).toBe(false);
  });

  it("leaves the operations room a room of its own: no sidebar, no top bar", () => {
    expect(isRoom("/events/0195f0a0/live")).toBe(true);
    expect(isRoom("/events/0195f0a0/live/")).toBe(true);
    expect(isRoom("/events/0195f0a0")).toBe(false);
    expect(isRoom("/events/0195f0a0/live/elsewhere")).toBe(false);
    pathname.current = "/events/0195f0a0/live";
    try {
      renderScreen(
        <AppShell me={OWNER}>
          <p>The room</p>
        </AppShell>,
      );
      expect(screen.getByRole("main")).toHaveTextContent("The room");
      expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
      expect(screen.queryByRole("banner")).toBeNull();
    } finally {
      pathname.current = "/";
    }
  });

  it("shows only the workspace's name on its switch button, which its accessible name contains (WCAG 2.5.3)", () => {
    renderScreen(<AppShell me={OWNER}>Page</AppShell>);

    const button = screen.getByRole("button", { name: /^Switch workspace/ });
    expect(button).toHaveTextContent(/^Ada's workspace$/);
    expect(button).toHaveAccessibleName("Switch workspace: Ada's workspace");
  });

  describe("switching workspace and signing out (tested before the UI rebuild moved them)", () => {
    const OTHER = {
      workspaceId: "0195f0a0-0000-7000-8000-0000000000bb",
      workspaceName: "Bletchley events",
      role: "MANAGER" as const,
      isDemo: false,
    };
    const TWO = { ...OWNER, memberships: [...OWNER.memberships, OTHER] };

    it("moves the session to the workspace chosen, then has the page rendered again", async () => {
      let asked: unknown;
      server.use(
        http.put("*/api/v1/me/active-workspace", async ({ request }) => {
          asked = await request.json();
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderScreen(<AppShell me={TWO}>Content</AppShell>);

      await userEvent.click(
        screen.getByRole("button", { name: /Switch workspace/ }),
      );
      expect(
        await screen.findByRole("menuitem", {
          name: OWNER.activeWorkspace.workspaceName,
        }),
      ).toHaveAttribute("aria-disabled", "true");
      await userEvent.click(
        screen.getByRole("menuitem", { name: "Bletchley events" }),
      );

      await waitFor(() => {
        expect(router.refresh).toHaveBeenCalled();
      });
      expect(asked).toEqual({ workspaceId: OTHER.workspaceId });
    });

    it("says so, and stays, when the workspace cannot be switched", async () => {
      server.use(
        http.put("*/api/v1/me/active-workspace", () =>
          HttpResponse.json({ title: "No" }, { status: 500 }),
        ),
      );
      renderScreen(<AppShell me={TWO}>Content</AppShell>);

      await userEvent.click(
        screen.getByRole("button", { name: /Switch workspace/ }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Bletchley events" }),
      );

      expect(
        await screen.findByText(
          "Could not switch workspace. Please try again.",
        ),
      ).toBeInTheDocument();
      expect(router.refresh).not.toHaveBeenCalled();
      expect(screen.getByText("Content")).toBeInTheDocument();
    });

    it("signs out, then goes to sign-in", async () => {
      let signedOut = false;
      server.use(
        http.post("*/api/v1/auth/sign-out", () => {
          signedOut = true;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderScreen(<AppShell me={OWNER}>Content</AppShell>);

      await userEvent.click(
        screen.getByRole("button", { name: OWNER.user.name }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Sign out" }),
      );

      await waitFor(() => {
        expect(router.replace).toHaveBeenCalledWith("/sign-in");
      });
      expect(signedOut).toBe(true);
    });

    it("goes to sign-in even when the API cannot sign the session out", async () => {
      server.use(
        http.post("*/api/v1/auth/sign-out", () => HttpResponse.error()),
      );
      renderScreen(<AppShell me={OWNER}>Content</AppShell>);

      await userEvent.click(
        screen.getByRole("button", { name: OWNER.user.name }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Sign out" }),
      );

      await waitFor(() => {
        expect(router.replace).toHaveBeenCalledWith("/sign-in");
      });
    });
  });
});
