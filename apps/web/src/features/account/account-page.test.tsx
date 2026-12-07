import { PASSWORD_MIN_LENGTH } from "@goliveboard/contracts";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { problem } from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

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
});
