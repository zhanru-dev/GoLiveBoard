import type {
  InviteRequestList,
  InviteRequestView,
  SignUpCodeList,
  SignUpCodeView,
} from "@goliveboard/contracts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { problem } from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { InvitesPage } from "./invites-page";

const ADMIN = { ...OWNER, platformAdmin: true };

const CODE: SignUpCodeView = {
  id: "0195f0a0-0000-7000-8000-0000000000c1",
  label: "acme-interview",
  maxUses: 2,
  expiresAt: "2026-12-31T12:00:00.000Z",
  createdAt: "2026-12-01T12:00:00.000Z",
  withdrawnAt: null,
  imported: false,
  email: null,
  status: "ACTIVE",
  uses: [
    {
      name: "Grace Hopper",
      email: "grace@example.com",
      usedAt: "2026-12-02T09:30:00.000Z",
    },
  ],
};

function serveCodes(
  list: SignUpCodeList,
  requests: InviteRequestList = { items: [] },
) {
  server.use(
    http.get("*/api/v1/admin/sign-up-codes", () => HttpResponse.json(list)),
    http.get("*/api/v1/admin/invite-requests", () =>
      HttpResponse.json(requests),
    ),
  );
}

const REQUEST: InviteRequestView = {
  id: "0195f0a0-0000-7000-8000-0000000000d1",
  name: "Grace Hopper",
  email: "grace@example.com",
  reason: "Our launch in March.",
  status: "PENDING",
  createdAt: "2026-12-07T09:00:00.000Z",
  decidedAt: null,
};

describe("InvitesPage (FR-ADM-1)", () => {
  it("is not there for anyone but the platform admin", () => {
    renderScreen(<InvitesPage />, OWNER);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This page was not found.",
    );
    expect(screen.queryByRole("heading", { name: "Invite codes" })).toBeNull();
  });

  it("lists the codes with who used them, and says whether sign-up needs one", async () => {
    serveCodes({
      required: true,
      items: [
        CODE,
        {
          ...CODE,
          id: "0195f0a0-0000-7000-8000-0000000000c2",
          label: "interview-1",
          maxUses: null,
          expiresAt: null,
          imported: true,
          status: "WITHDRAWN",
          withdrawnAt: "2026-12-03T12:00:00.000Z",
          uses: [],
        },
      ],
    });
    renderScreen(<InvitesPage />, ADMIN);

    const acme = (
      await screen.findByRole("rowheader", { name: "acme-interview" })
    ).parentElement;
    expect(acme).toHaveTextContent("Works");
    expect(acme).toHaveTextContent("1 of 2");
    expect(acme).toHaveTextContent("Grace Hopper (grace@example.com)");
    const imported = screen.getByRole("rowheader", {
      name: /interview-1/,
    }).parentElement;
    expect(imported).toHaveTextContent("From the old parameter");
    expect(imported).toHaveTextContent("Withdrawn");
    expect(imported).toHaveTextContent("0, no limit");
    expect(imported).toHaveTextContent("No end");
    expect(
      within(imported ?? document.body).queryByRole("button", {
        name: /Withdraw/,
      }),
    ).toBeNull();
    expect(
      screen.getByText(
        /Creating a workspace on this deployment needs an invite code/,
      ),
    ).toBeInTheDocument();
    // The admin is asked to protect the account (FR-AUTH-7).
    expect(
      screen.getByRole("link", { name: "Turn on two-step verification" }),
    ).toHaveAttribute("href", "/settings/account");
  });

  it("does not ask an admin who has two-step verification on", async () => {
    serveCodes({ required: true, items: [] });
    renderScreen(<InvitesPage />, {
      ...ADMIN,
      user: { ...ADMIN.user, twoStep: true },
    });

    expect(await screen.findByText("No codes yet.")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Turn on two-step verification" }),
    ).toBeNull();
  });

  it("makes a code and shows it this once", async () => {
    serveCodes({ required: true, items: [] });
    const bodies: unknown[] = [];
    server.use(
      http.post("*/api/v1/admin/sign-up-codes", async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(
          {
            code: "K7QX2-9MDTR-4WZB8-HNC3P",
            signUpCode: { ...CODE, label: "globex", uses: [] },
          },
          { status: 201 },
        );
      }),
    );
    renderScreen(<InvitesPage />, ADMIN);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Who it is for"), "globex");
    await user.selectOptions(
      screen.getByLabelText("Sign-ups it allows"),
      "No limit",
    );
    await user.selectOptions(screen.getByLabelText("Works for"), "90 days");
    await user.click(screen.getByRole("button", { name: "Make a code" }));

    await vi.waitFor(() => {
      expect(bodies).toEqual([
        { label: "globex", maxUses: null, validDays: 90 },
      ]);
    });
    const shown = await screen.findByRole("status");
    expect(shown).toHaveTextContent("Code for globex");
    expect(shown).toHaveTextContent("K7QX2-9MDTR-4WZB8-HNC3P");
    expect(shown).toHaveTextContent("it is shown only once");
    expect(screen.getByLabelText("Who it is for")).toHaveValue("");

    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    await user.click(within(shown).getByRole("button", { name: "Copy code" }));
    expect(writeText).toHaveBeenCalledWith("K7QX2-9MDTR-4WZB8-HNC3P");
    await user.click(within(shown).getByRole("button", { name: "Done" }));
    expect(screen.queryByText("K7QX2-9MDTR-4WZB8-HNC3P")).toBeNull();
  });

  it("shows a label in use beside its field, and checks one before sending", async () => {
    serveCodes({ required: true, items: [] });
    const bodies: unknown[] = [];
    server.use(
      http.post("*/api/v1/admin/sign-up-codes", async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(
          problem(400, "VALIDATION_FAILED", {
            errors: [
              {
                path: "label",
                code: "custom",
                message: "That label is already in use. Choose another.",
              },
            ],
          }),
          { status: 400 },
        );
      }),
    );
    renderScreen(<InvitesPage />, ADMIN);
    const user = userEvent.setup();
    const label = await screen.findByLabelText("Who it is for");

    await user.type(label, "Not A Label");
    await user.click(screen.getByRole("button", { name: "Make a code" }));
    expect(
      await screen.findByText(/Use lower-case letters, digits and hyphens/),
    ).toBeInTheDocument();
    expect(bodies).toEqual([]);

    await user.clear(label);
    await user.type(label, "acme-interview");
    await user.click(screen.getByRole("button", { name: "Make a code" }));
    expect(
      await screen.findByText("That label is already in use. Choose another."),
    ).toBeInTheDocument();
  });

  it("withdraws a code once confirmed", async () => {
    serveCodes({ required: true, items: [CODE] });
    const withdrawn: string[] = [];
    server.use(
      http.post(
        "*/api/v1/admin/sign-up-codes/:codeId/withdraw",
        ({ params }) => {
          withdrawn.push(String(params.codeId));
          return HttpResponse.json({ ...CODE, status: "WITHDRAWN" });
        },
      ),
    );
    renderScreen(<InvitesPage />, ADMIN);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", {
        name: "Withdraw the code for acme-interview",
      }),
    );
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Keep it",
      }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(withdrawn).toEqual([]);
    await user.click(
      screen.getByRole("button", {
        name: "Withdraw the code for acme-interview",
      }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Accounts already made with it stay.");
    expect(withdrawn).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Withdraw" }));

    await vi.waitFor(() => {
      expect(withdrawn).toEqual([CODE.id]);
    });
  });

  it("answers a waiting request: approving emails a code, declining sends nothing (FR-ADM-2)", async () => {
    serveCodes(
      { required: true, items: [] },
      {
        items: [
          REQUEST,
          {
            ...REQUEST,
            id: "0195f0a0-0000-7000-8000-0000000000d2",
            name: "Alan Turing",
            email: "alan@example.com",
            reason: "",
          },
          {
            ...REQUEST,
            id: "0195f0a0-0000-7000-8000-0000000000d3",
            name: "Ada Byron",
            email: "ada@example.com",
            status: "DECLINED",
            decidedAt: "2026-12-06T09:00:00.000Z",
          },
        ],
      },
    );
    const answers: string[] = [];
    server.use(
      http.post(
        "*/api/v1/admin/invite-requests/:requestId/:decision",
        ({ params }) => {
          answers.push(
            `${String(params.decision)} ${String(params.requestId)}`,
          );
          return HttpResponse.json({
            ...REQUEST,
            status: params.decision === "approve" ? "APPROVED" : "DECLINED",
            decidedAt: "2026-12-07T10:00:00.000Z",
          });
        },
      ),
    );
    renderScreen(<InvitesPage />, ADMIN);
    const user = userEvent.setup();

    expect(
      await screen.findByRole("heading", { name: "Requests (2)" }),
    ).toBeInTheDocument();
    const waiting = screen.getByRole("list", { name: "Waiting requests" });
    expect(waiting).toHaveTextContent("Grace Hopper (grace@example.com)");
    expect(waiting).toHaveTextContent("Our launch in March.");
    expect(waiting).not.toHaveTextContent("Ada Byron");
    await user.click(
      within(waiting).getByRole("button", {
        name: "Approve the request from Grace Hopper",
      }),
    );
    await user.click(
      within(waiting).getByRole("button", {
        name: "Decline the request from Alan Turing",
      }),
    );

    await vi.waitFor(() => {
      expect(answers).toEqual([
        `approve ${REQUEST.id}`,
        "decline 0195f0a0-0000-7000-8000-0000000000d2",
      ]);
    });
    expect(
      await screen.findByText("A code is on its way to grace@example.com"),
    ).toBeInTheDocument();
    // The answered ones, out of the way until asked for.
    const answered = screen.getByText("Answered requests");
    expect(
      screen.getByText("Ada Byron (ada@example.com): declined"),
    ).not.toBeVisible();
    await user.click(answered);
    expect(
      screen.getByText("Ada Byron (ada@example.com): declined"),
    ).toBeVisible();
  });
});
