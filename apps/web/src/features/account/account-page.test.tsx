import { PASSWORD_MIN_LENGTH } from "@goliveboard/contracts";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { problem } from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";
import { router } from "@/testing/setup";

import { AccountPage } from "./account-page";

/** Answers the change with `answer`, and records what was sent. */
function serveChange(
  answer: () => Response = () => new HttpResponse(null, { status: 204 }),
) {
  const bodies: unknown[] = [];
  server.use(
    http.put("*/api/v1/me/password", async ({ request }) => {
      bodies.push(await request.json());
      return answer();
    }),
  );
  return bodies;
}

async function changeTo(current: string, next: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Current password"), current);
  await user.type(screen.getByLabelText("New password"), next);
  await user.click(screen.getByRole("button", { name: "Change password" }));
}

describe("AccountPage (FR-AUTH-6)", () => {
  it("shows who is signed in, and changes the password", async () => {
    const bodies = serveChange();
    renderScreen(<AccountPage />, OWNER);

    expect(screen.getByText(OWNER.user.email)).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toHaveAccessibleDescription(
      `At least ${String(PASSWORD_MIN_LENGTH)} characters. Your other devices will be signed out.`,
    );
    await changeTo("correct horse battery staple", "a brand new passphrase");

    await vi.waitFor(() => {
      expect(bodies).toEqual([
        {
          currentPassword: "correct horse battery staple",
          newPassword: "a brand new passphrase",
        },
      ]);
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your password has been changed. Your other devices have been signed out.",
    );
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("New password")).toHaveValue("");
  });

  it("shows a wrong current password beside its field", async () => {
    serveChange(() =>
      HttpResponse.json(
        problem(400, "VALIDATION_FAILED", {
          errors: [
            {
              path: "currentPassword",
              code: "custom",
              message: "That is not your current password.",
            },
          ],
        }),
        { status: 400 },
      ),
    );
    renderScreen(<AccountPage />, OWNER);

    await changeTo("not it", "a brand new passphrase");

    expect(
      await screen.findByText("That is not your current password."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("checks the new password's length before sending it", async () => {
    const bodies = serveChange();
    renderScreen(<AccountPage />, OWNER);

    await changeTo("correct horse battery staple", "short");

    expect(
      await screen.findByText(
        `Use at least ${String(PASSWORD_MIN_LENGTH)} characters`,
      ),
    ).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it("says the demo's shared accounts keep their passwords", () => {
    renderScreen(<AccountPage />, {
      ...OWNER,
      activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
    });

    expect(
      screen.getByText(/Everyone shares the demo's accounts/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Current password")).toBeNull();
  });

  describe("two-step verification (FR-AUTH-7)", () => {
    const CODES = Array.from(
      { length: 10 },
      (_, index) => `abcde-${String(10_000 + index)}`,
    );

    it("is set up from a QR code, and gives the recovery codes once", async () => {
      const confirmations: unknown[] = [];
      server.use(
        http.post("*/api/v1/me/two-step/setup", () =>
          HttpResponse.json({
            qrCode: "data:image/png;base64,AAAA",
            secret: "JBSW Y3DP EHPK 3PXP",
          }),
        ),
        http.post("*/api/v1/me/two-step/confirm", async ({ request }) => {
          confirmations.push(await request.json());
          return HttpResponse.json({ recoveryCodes: CODES });
        }),
      );
      renderScreen(<AccountPage />, OWNER);
      const user = userEvent.setup();

      expect(
        screen.getByText(/so a stolen password is not enough/),
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole("button", { name: "Set up two-step verification" }),
      );
      expect(
        await screen.findByRole("img", {
          name: "QR code for your authenticator app",
        }),
      ).toHaveAttribute("src", "data:image/png;base64,AAAA");
      expect(screen.getByText("JBSW Y3DP EHPK 3PXP")).toBeInTheDocument();
      await user.type(
        screen.getByLabelText("Code from your authenticator app"),
        "123456",
      );
      await user.type(screen.getByLabelText("Your password"), "my password");
      await user.click(
        screen.getByRole("button", { name: "Turn on two-step verification" }),
      );

      const codes = await screen.findByRole("list", { name: "Recovery codes" });
      expect(confirmations).toEqual([
        { code: "123456", password: "my password" },
      ]);
      expect(codes.querySelectorAll("li")).toHaveLength(10);
      expect(codes).toHaveTextContent("abcde-10000");
      expect(router.refresh).toHaveBeenCalled();
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
      });
      await user.click(screen.getByRole("button", { name: "Copy the codes" }));
      expect(writeText).toHaveBeenCalledWith(CODES.join("\n"));
      await user.click(
        screen.getByRole("button", { name: "I have kept them" }),
      );
      expect(screen.queryByRole("list", { name: "Recovery codes" })).toBeNull();
      expect(
        screen.getByText(/Each sign-in asks for the code/),
      ).toBeInTheDocument();
    });

    it("is turned off with the password and a code", async () => {
      const bodies: unknown[] = [];
      server.use(
        http.post("*/api/v1/me/two-step/disable", async ({ request }) => {
          bodies.push(await request.json());
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderScreen(<AccountPage />, {
        ...OWNER,
        user: { ...OWNER.user, twoStep: true },
      });
      const user = userEvent.setup();

      await user.type(
        screen.getByLabelText("Code from your authenticator app"),
        "abcde-10000",
      );
      await user.type(screen.getByLabelText("Your password"), "my password");
      await user.click(
        screen.getByRole("button", { name: "Turn off two-step verification" }),
      );

      await vi.waitFor(() => {
        expect(bodies).toEqual([
          { code: "abcde-10000", password: "my password" },
        ]);
      });
      expect(
        await screen.findByRole("button", {
          name: "Set up two-step verification",
        }),
      ).toBeInTheDocument();
    });

    it("is not offered to the demo's shared accounts", () => {
      renderScreen(<AccountPage />, {
        ...OWNER,
        activeWorkspace: { ...OWNER.activeWorkspace, isDemo: true },
      });

      expect(
        screen.queryByRole("heading", { name: "Two-step verification" }),
      ).toBeNull();
    });
  });
});
