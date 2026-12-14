import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { problem } from "@/testing/events";
import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { AcceptInvitation } from "./accept-invitation";

const PREVIEW = {
  workspaceName: "Northwind Events",
  role: "MANAGER",
  email: "grace@example.com",
  accountExists: false,
};

function serve(preview: object, accepted: unknown[]) {
  server.use(
    http.post("*/api/v1/team-invitations/preview", () =>
      HttpResponse.json(preview),
    ),
    http.post("*/api/v1/team-invitations/accept", async ({ request }) => {
      accepted.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

afterEach(() => {
  window.location.hash = "";
});

describe("AcceptInvitation", () => {
  it("creates an account and joins, then offers to sign in", async () => {
    window.location.hash = "#token=invite-1";
    const accepted: unknown[] = [];
    serve(PREVIEW, accepted);
    renderScreen(<AcceptInvitation />);
    const user = userEvent.setup();

    expect(
      await screen.findByText(/You have been invited to join/),
    ).toHaveTextContent(
      "Northwind Events as Manager, with the address grace@example.com",
    );
    await user.type(screen.getByLabelText("Your name"), "Grace Hopper");
    await user.type(
      screen.getByLabelText("Choose a password"),
      "a brand new passphrase",
    );
    await user.click(
      screen.getByRole("button", { name: "Create account and join" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "You have joined Northwind Events.",
    );
    expect(accepted).toEqual([
      {
        token: "invite-1",
        name: "Grace Hopper",
        password: "a brand new passphrase",
      },
    ]);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in",
    );
  });

  it("joins with an account that exists in one click", async () => {
    window.location.hash = "#token=invite-2";
    const accepted: unknown[] = [];
    serve({ ...PREVIEW, accountExists: true }, accepted);
    renderScreen(<AcceptInvitation />);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Join workspace" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "You have joined Northwind Events.",
    );
    expect(accepted).toEqual([{ token: "invite-2" }]);
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });

  it("says a link without a token is not valid", () => {
    renderScreen(<AcceptInvitation />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This invitation link is invalid, has expired or has already been used.",
    );
  });

  it("says so when the invitation has expired", async () => {
    window.location.hash = "#token=old";
    server.use(
      http.post("*/api/v1/team-invitations/preview", () =>
        HttpResponse.json(problem(400, "TOKEN_INVALID"), { status: 400 }),
      ),
    );
    renderScreen(<AcceptInvitation />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ask the workspace Owner for a new one.",
    );
  });
});
