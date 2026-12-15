import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { RegistrationForm } from "./registration-form";

const SLUG = "product-launch-x1y2z3a4b5";

function captureRegistrations() {
  const bodies: unknown[] = [];
  server.use(
    http.post(
      `*/api/v1/public/events/${SLUG}/registrations`,
      async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ status: "accepted" }, { status: 202 });
      },
    ),
  );
  return bodies;
}

async function fillIn(consent: boolean) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
  await user.type(screen.getByLabelText("Email address"), "ada@example.com");
  if (consent) {
    await user.click(screen.getByLabelText(/agree to it/));
  }
  await user.click(screen.getByRole("button", { name: "Register" }));
}

describe("RegistrationForm (FR-AD-3, FR-AD-6)", () => {
  it("registers with the notice version and consent, and says the same whatever the outcome", async () => {
    const bodies = captureRegistrations();
    renderScreen(
      <RegistrationForm
        slug={SLUG}
        privacyNoticeVersion="2026-11"
        demoMode={false}
      />,
    );

    await fillIn(true);

    expect(bodies).toEqual([
      {
        name: "Ada Lovelace",
        email: "ada@example.com",
        privacyNoticeVersion: "2026-11",
        consent: true,
        remindersOptIn: true,
      },
    ]);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "If this address can register, we have sent it a link",
    );
    // It may well be in junk: say where to look.
    expect(screen.getByRole("status")).toHaveTextContent(
      "Not there within a few minutes? Look in your junk or spam folder",
    );
    expect(
      screen.queryByRole("link", { name: "Open the demo inbox" }),
    ).toBeNull();
  });

  it("asks for consent before sending anything", async () => {
    const bodies = captureRegistrations();
    renderScreen(
      <RegistrationForm
        slug={SLUG}
        privacyNoticeVersion="2026-11"
        demoMode={false}
      />,
    );

    await fillIn(false);

    expect(
      await screen.findByText("Agree to the privacy notice to register"),
    ).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it("points a demo visitor to the demo inbox", async () => {
    captureRegistrations();
    renderScreen(
      <RegistrationForm slug={SLUG} privacyNoticeVersion="2026-11" demoMode />,
    );

    await fillIn(true);

    expect(
      await screen.findByRole("link", { name: "Open the demo inbox" }),
    ).toHaveAttribute("href", "/demo-inbox");
    // Nothing is sent, so there is no junk folder to look in.
    expect(screen.getByRole("status")).not.toHaveTextContent(/junk/);
  });

  it("shows the API's field errors next to their fields", async () => {
    server.use(
      http.post(`*/api/v1/public/events/${SLUG}/registrations`, () =>
        HttpResponse.json(
          {
            type: "/problems/validation-failed",
            title: "The request is not valid",
            status: 400,
            code: "VALIDATION_FAILED",
            requestId: "r",
            errors: [
              {
                path: "email",
                code: "invalid_format",
                message: "Enter an address that can receive email",
              },
            ],
          },
          { status: 400 },
        ),
      ),
    );
    renderScreen(
      <RegistrationForm
        slug={SLUG}
        privacyNoticeVersion="2026-11"
        demoMode={false}
      />,
    );

    await fillIn(true);

    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
      "Enter an address that can receive email",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  describe("at an event open to some addresses only (FR-AD-2)", () => {
    it("says which, at the address field itself", () => {
      renderScreen(
        <RegistrationForm
          slug={SLUG}
          privacyNoticeVersion="2026-11"
          demoMode
          allowedDomains={["northwind.example"]}
        />,
      );

      const email = screen.getByLabelText("Email address");
      expect(email).toHaveAccessibleDescription(
        "Use an address at northwind.example.",
      );
      expect(email).toHaveAttribute("placeholder", "name@northwind.example");
    });

    it("names every address the event admits", () => {
      renderScreen(
        <RegistrationForm
          slug={SLUG}
          privacyNoticeVersion="2026-11"
          demoMode={false}
          allowedDomains={["northwind.example", "contoso.example"]}
        />,
      );

      expect(
        screen.getByLabelText("Email address"),
      ).toHaveAccessibleDescription(
        "Use an address at northwind.example or contoso.example.",
      );
    });

    it("stops another address before sending, and sends one of the event's, whatever its case, as the API admits it", async () => {
      const bodies = captureRegistrations();
      renderScreen(
        <RegistrationForm
          slug={SLUG}
          privacyNoticeVersion="2026-11"
          demoMode
          allowedDomains={["northwind.example"]}
        />,
      );
      const user = userEvent.setup();

      await fillIn(true);

      const email = screen.getByLabelText("Email address");
      expect(email).toHaveAttribute("aria-invalid", "true");
      expect(email).toHaveAccessibleDescription(
        "Use an address at northwind.example. That address is not at northwind.example",
      );
      expect(bodies).toEqual([]);

      await user.clear(email);
      await user.type(email, "Ada@Northwind.Example");
      await user.click(screen.getByRole("button", { name: "Register" }));

      expect(await screen.findByRole("status")).toBeInTheDocument();
      expect(bodies).toEqual([
        expect.objectContaining({ email: "Ada@Northwind.Example" }),
      ]);
    });

    it("checks the part after the last @, as the API does", async () => {
      const bodies = captureRegistrations();
      renderScreen(
        <RegistrationForm
          slug={SLUG}
          privacyNoticeVersion="2026-11"
          demoMode
          allowedDomains={["northwind.example"]}
        />,
      );
      const user = userEvent.setup();
      await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
      // An @ in a quoted local part: the domain is what follows the last.
      await user.type(
        screen.getByLabelText("Email address"),
        '"ada@home"@northwind.example',
      );
      await user.click(screen.getByLabelText(/agree to it/));
      await user.click(screen.getByRole("button", { name: "Register" }));

      expect(await screen.findByRole("status")).toBeInTheDocument();
      expect(bodies).toEqual([
        expect.objectContaining({ email: '"ada@home"@northwind.example' }),
      ]);
    });
  });

  it("says nothing of domains at an event open to any address", () => {
    renderScreen(
      <RegistrationForm slug={SLUG} privacyNoticeVersion="2026-11" demoMode />,
    );

    const email = screen.getByLabelText("Email address");
    expect(email).not.toHaveAccessibleDescription();
    expect(email).not.toHaveAttribute("placeholder");
  });
});
