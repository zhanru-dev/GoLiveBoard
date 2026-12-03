import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { DemoInbox, linkLabel } from "./demo-inbox";

describe("DemoInbox (FR-AUTH-5)", () => {
  it("shows this browser's messages, with links to this site as named buttons", async () => {
    const origin = window.location.origin;
    const verify = `${origin}/e/launch/verify#token=abc`;
    server.use(
      http.get("*/api/v1/public/demo-inbox", () =>
        HttpResponse.json({
          messages: [
            {
              id: "0195f0a0-0000-7000-8000-0000000000a1",
              subject: "Confirm your registration for Product launch",
              text: `Confirm here:\n${verify}\nNot here: https://evil.example/x`,
              receivedAt: "2026-11-14T12:00:00.000Z",
            },
          ],
        }),
      ),
    );

    renderScreen(<DemoInbox />);

    const message = await screen.findByRole("article", {
      name: "Confirm your registration for Product launch",
    });
    const links = within(message).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([verify]);
    expect(links[0]).toHaveAccessibleName("Confirm and join");
    // The raw link is there for whoever asks, folded away.
    const details = within(message)
      .getByText("Show the full links")
      .closest("details");
    expect(details).not.toHaveAttribute("open");
    expect(details).toHaveTextContent(verify);
    expect(details).not.toHaveTextContent("evil.example");
    expect(message).toHaveTextContent("https://evil.example/x");
  });
});

describe("linkLabel", () => {
  const origin = "https://goliveboard.example";

  it.each([
    [`${origin}/e/launch-x1/verify#token=abc`, "Confirm and join"],
    [`${origin}/e/launch-x1`, "Open the event page"],
    [`${origin}/reminders/unsubscribe#token=abc`, "Stop reminders"],
    [`${origin}/something-else`, "Open the link"],
  ])("names %s %j", (url, label) => {
    expect(linkLabel(url)).toBe(label);
  });
});
