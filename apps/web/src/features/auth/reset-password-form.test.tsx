import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { problem } from "@/testing/events";
import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { ResetPasswordForm } from "./reset-password-form";

afterEach(() => {
  window.location.hash = "";
});

describe("ResetPasswordForm", () => {
  it("sets the new password with the link's token, then offers to sign in", async () => {
    window.location.hash = "#token=link-token-1";
    const sent: unknown[] = [];
    server.use(
      http.post("*/api/v1/auth/password-reset/confirm", async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderScreen(<ResetPasswordForm />);
    const user = userEvent.setup();

    await user.type(
      screen.getByLabelText("New password"),
      "a brand new passphrase",
    );
    await user.click(screen.getByRole("button", { name: "Set new password" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "signed out everywhere",
    );
    expect(sent).toEqual([
      { token: "link-token-1", password: "a brand new passphrase" },
    ]);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in",
    );
  });

  it("cannot be sent from a link without a token", () => {
    renderScreen(<ResetPasswordForm />);

    expect(
      screen.getByRole("button", { name: "Set new password" }),
    ).toBeDisabled();
  });

  it("shows the API's refusal of a used link", async () => {
    window.location.hash = "#token=used";
    server.use(
      http.post("*/api/v1/auth/password-reset/confirm", () =>
        HttpResponse.json(problem(400, "TOKEN_INVALID"), { status: 400 }),
      ),
    );
    renderScreen(<ResetPasswordForm />);
    const user = userEvent.setup();

    await user.type(
      screen.getByLabelText("New password"),
      "a brand new passphrase",
    );
    await user.click(screen.getByRole("button", { name: "Set new password" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
