import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { server } from "@/testing/server";
import { renderScreen } from "@/testing/render";
import { router } from "@/testing/setup";

import { SignUpForm } from "./sign-up-form";

const user = () => userEvent.setup();

async function fillIn(inviteCode?: string) {
  const person = user();
  if (inviteCode !== undefined) {
    await person.type(screen.getByLabelText("Invite code"), inviteCode);
  }
  await person.type(screen.getByLabelText("Your name"), "Ada Lovelace");
  await person.type(screen.getByLabelText("Email address"), "ada@example.com");
  await person.type(screen.getByLabelText("Password"), "correct horse battery");
  await person.click(screen.getByRole("button", { name: "Create account" }));
}

function acceptSignUp() {
  const bodies: unknown[] = [];
  server.use(
    http.post("*/api/v1/auth/sign-up", async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ status: "accepted" }, { status: 202 });
    }),
    http.post(
      "*/api/v1/auth/sign-in",
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
  return bodies;
}

describe("SignUpForm", () => {
  it("asks for no invite code when none is required", async () => {
    const bodies = acceptSignUp();
    renderScreen(<SignUpForm />);

    expect(screen.queryByLabelText("Invite code")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ask for one" })).toBeNull();
    await fillIn();

    expect(bodies).toEqual([
      {
        name: "Ada Lovelace",
        email: "ada@example.com",
        password: "correct horse battery",
      },
    ]);
    expect(router.replace).toHaveBeenCalledWith("/events");
  });

  it("sends the invite code when one is required", async () => {
    const bodies = acceptSignUp();
    renderScreen(<SignUpForm codeRequired />);
    // Without a code, one can be asked for (FR-ADM-2).
    expect(screen.getByRole("link", { name: "Ask for one" })).toHaveAttribute(
      "href",
      "/request-invite",
    );

    await fillIn("kestrel-lantern");

    expect(bodies).toEqual([
      expect.objectContaining({ inviteCode: "kestrel-lantern" }),
    ]);
    expect(router.replace).toHaveBeenCalledWith("/events");
  });

  it("asks for the code before sending anything", async () => {
    const bodies = acceptSignUp();
    renderScreen(<SignUpForm codeRequired />);

    await fillIn();

    expect(
      await screen.findByText("Enter your invite code"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Invite code")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(bodies).toEqual([]);
  });

  it("shows a refused code on the code field", async () => {
    server.use(
      http.post("*/api/v1/auth/sign-up", () =>
        HttpResponse.json(
          {
            type: "/problems/sign-up-code-invalid",
            title: "That invite code is not valid",
            status: 403,
            code: "SIGN_UP_CODE_INVALID",
            requestId: "req-1",
          },
          {
            status: 403,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      ),
    );
    renderScreen(<SignUpForm codeRequired />);

    await fillIn("wrong-code");

    expect(
      await screen.findByText("That invite code is not valid"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Invite code")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("lets the person check the password they typed, instead of typing it twice", async () => {
    const bodies = acceptSignUp();
    renderScreen(<SignUpForm />);
    const password = screen.getByLabelText("Password");
    await user().type(password, "correct horse battery");

    await user().click(screen.getByRole("button", { name: "Show password" }));

    expect(password).toHaveAttribute("type", "text");
    expect(password).toHaveValue("correct horse battery");
    expect(screen.queryByLabelText(/confirm/i)).toBeNull();
    expect(bodies).toEqual([]);
  });

  it("says it is creating the workspace while it waits, and links to signing in", async () => {
    let answer: (() => void) | undefined;
    server.use(
      http.post(
        "*/api/v1/auth/sign-up",
        () =>
          new Promise<Response>((resolve) => {
            answer = () => {
              resolve(
                HttpResponse.json({ status: "accepted" }, { status: 202 }),
              );
            };
          }),
      ),
      http.post(
        "*/api/v1/auth/sign-in",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    renderScreen(<SignUpForm />);

    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in",
    );
    const person = user();
    await person.type(screen.getByLabelText("Your name"), "Ada Lovelace");
    await person.type(
      screen.getByLabelText("Email address"),
      "ada@example.com",
    );
    await person.type(
      screen.getByLabelText("Password"),
      "correct horse battery",
    );
    void person.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByRole("button", { name: "Creating your workspace…" }),
    ).toBeDisabled();
    answer?.();
    await vi.waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/events");
    });
  });
});
