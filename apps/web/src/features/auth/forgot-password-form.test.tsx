import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { ForgotPasswordForm } from "./forgot-password-form";

describe("ForgotPasswordForm", () => {
  it("asks for a link, and says so without saying whether the account exists", async () => {
    const sent: unknown[] = [];
    server.use(
      http.post("*/api/v1/auth/password-reset/request", async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 202 });
      }),
    );
    renderScreen(<ForgotPasswordForm />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email address"), "ada@example.com");
    await user.click(
      screen.getByRole("button", { name: "Email me a reset link" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "If an account uses that address, we have emailed it a link",
    );
    expect(sent).toEqual([{ email: "ada@example.com" }]);
  });

  it("checks the address before sending anything", async () => {
    renderScreen(<ForgotPasswordForm />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email address"), "not an address");
    await user.click(
      screen.getByRole("button", { name: "Email me a reset link" }),
    );

    expect(screen.getByLabelText("Email address")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });
});
