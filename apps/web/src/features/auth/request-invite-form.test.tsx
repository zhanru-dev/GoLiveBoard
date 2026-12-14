import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { RequestInviteForm } from "./request-invite-form";

function acceptRequests() {
  const bodies: unknown[] = [];
  server.use(
    http.post("*/api/v1/auth/invite-requests", async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ status: "accepted" }, { status: 202 });
    }),
  );
  return bodies;
}

describe("RequestInviteForm (FR-ADM-2)", () => {
  it("asks for a code, and says where it will come", async () => {
    const bodies = acceptRequests();
    renderScreen(<RequestInviteForm />);
    const user = userEvent.setup();

    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription(
      "The code will only work with this address.",
    );
    expect(
      screen.getByText(/deleted 30 days after the answer/),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Your name"), "Grace Hopper");
    await user.type(
      screen.getByLabelText("Email address"),
      "grace@example.com",
    );
    await user.type(
      screen.getByLabelText("What will you use GoLiveBoard for? (optional)"),
      "Our launch in March.",
    );
    await user.click(screen.getByRole("button", { name: "Ask for a code" }));

    await vi.waitFor(() => {
      expect(bodies).toEqual([
        {
          name: "Grace Hopper",
          email: "grace@example.com",
          reason: "Our launch in March.",
          website: "",
        },
      ]);
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "If your request is approved, a code will come to grace@example.com by email.",
    );
    expect(
      screen.getByRole("link", { name: "Back to the start" }),
    ).toHaveAttribute("href", "/");
  });

  it("keeps the robots' field out of sight and out of the tab order", () => {
    renderScreen(<RequestInviteForm />);

    const trap = screen.getByLabelText("Website", { selector: "input" });
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap.closest("[aria-hidden]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("checks the name and address before sending", async () => {
    const bodies = acceptRequests();
    renderScreen(<RequestInviteForm />);

    await userEvent.click(
      screen.getByRole("button", { name: "Ask for a code" }),
    );

    expect(
      await screen.findByText("Enter a valid email address"),
    ).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });
});
