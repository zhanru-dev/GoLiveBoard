import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { problem } from "@/testing/events";

import { server } from "@/testing/server";
import { renderScreen } from "@/testing/render";
import { router } from "@/testing/setup";

import { SignInForm } from "./sign-in-form";

async function fillIn(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email address"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("SignInForm", () => {
  it("signs in and opens the app", async () => {
    let body: unknown;
    server.use(
      http.post("*/api/v1/auth/sign-in", async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderScreen(<SignInForm />);

    await fillIn("ada@example.com", "correct horse battery");

    expect(body).toEqual({
      email: "ada@example.com",
      password: "correct horse battery",
    });
    expect(router.replace).toHaveBeenCalledWith("/events");
  });

  it("shows the API's message when the credentials are wrong", async () => {
    server.use(
      http.post("*/api/v1/auth/sign-in", () =>
        HttpResponse.json(
          {
            type: "/problems/credentials-invalid",
            title: "The email address or password is incorrect",
            status: 401,
            code: "CREDENTIALS_INVALID",
            requestId: "req-1",
          },
          {
            status: 401,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      ),
    );
    renderScreen(<SignInForm />);

    await fillIn("ada@example.com", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The email address or password is incorrect",
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("checks the email address before sending anything", async () => {
    renderScreen(<SignInForm />);

    await fillIn("not-an-email", "whatever");

    expect(
      await screen.findByText("Enter a valid email address"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  describe("two-step verification (FR-AUTH-7)", () => {
    function answer(second: () => Response) {
      const bodies: unknown[] = [];
      server.use(
        http.post("*/api/v1/auth/sign-in", async ({ request }) => {
          const body = (await request.json()) as { code?: string };
          bodies.push(body);
          return body.code === undefined
            ? HttpResponse.json(
                problem(401, "SECOND_FACTOR_REQUIRED", {
                  title: "Enter the code from your authenticator app",
                }),
                { status: 401 },
              )
            : second();
        }),
      );
      return bodies;
    }

    it("asks for the app's code once the password is right, then sends it", async () => {
      const bodies = answer(() => new HttpResponse(null, { status: 204 }));
      renderScreen(<SignInForm />);
      const user = userEvent.setup();

      await fillIn("ada@example.com", "correct horse battery");
      const code = await screen.findByLabelText(
        "Code from your authenticator app",
      );
      await vi.waitFor(() => {
        expect(code).toHaveFocus();
      });
      expect(code).toHaveAttribute("autocomplete", "one-time-code");
      expect(router.replace).not.toHaveBeenCalled();
      await user.type(code, "123456");
      await user.click(screen.getByRole("button", { name: "Sign in" }));

      await vi.waitFor(() => {
        expect(bodies).toEqual([
          { email: "ada@example.com", password: "correct horse battery" },
          {
            email: "ada@example.com",
            password: "correct horse battery",
            code: "123456",
          },
        ]);
      });
      expect(router.replace).toHaveBeenCalledWith("/events");
    });

    it("shows a wrong code beside its field", async () => {
      answer(() =>
        HttpResponse.json(problem(401, "SECOND_FACTOR_INVALID"), {
          status: 401,
        }),
      );
      renderScreen(<SignInForm />);
      const user = userEvent.setup();

      await fillIn("ada@example.com", "correct horse battery");
      await user.type(
        await screen.findByLabelText("Code from your authenticator app"),
        "000000",
      );
      await user.click(screen.getByRole("button", { name: "Sign in" }));

      expect(
        await screen.findByText("That code is not right."),
      ).toBeInTheDocument();
      expect(router.replace).not.toHaveBeenCalled();
    });
  });

  it("says it is signing in while it waits, and links to a reset and to sign-up", async () => {
    let answer: (() => void) | undefined;
    server.use(
      http.post(
        "*/api/v1/auth/sign-in",
        () =>
          new Promise<Response>((resolve) => {
            answer = () => {
              resolve(new HttpResponse(null, { status: 204 }));
            };
          }),
      ),
    );
    renderScreen(<SignInForm />);

    expect(
      screen.getByRole("link", { name: "Forgotten your password?" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(
      screen.getByRole("link", { name: "Create an account" }),
    ).toHaveAttribute("href", "/sign-up");
    await fillIn("ada@example.com", "correct horse battery");

    expect(
      await screen.findByRole("button", { name: "Signing in…" }),
    ).toBeDisabled();
    answer?.();
    await vi.waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/events");
    });
  });
});
