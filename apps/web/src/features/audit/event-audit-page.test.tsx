import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { anEvent } from "@/testing/events";
import { OWNER, renderScreen } from "@/testing/render";
import { server } from "@/testing/server";

import { EventAuditPage } from "./event-audit-page";

const EVENT_ID = "0195f0a0-0000-7000-8000-0000000000e0";

describe("EventAuditPage", () => {
  it("shows one event's trail as a page of the event, under its tabs and title (the owner's newcomer test)", async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(`*/api/v1/events/${EVENT_ID}`, () =>
        HttpResponse.json(anEvent({ id: EVENT_ID, title: "Product launch" })),
      ),
      http.get("*/api/v1/workspace/members", () => HttpResponse.json([])),
      http.get("*/api/v1/audit-entries", ({ request }) => {
        queries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );

    renderScreen(<EventAuditPage eventId={EVENT_ID} />, OWNER);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Audit trail: Product launch",
      }),
    ).toBeVisible();
    const tabs = screen.getByRole("navigation", { name: "Event pages" });
    expect(
      within(tabs).getByRole("link", { name: /Audit trail/ }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(tabs).getByRole("link", { name: /Launch Control/ }),
    ).toHaveAttribute("href", `/events/${EVENT_ID}`);
    expect(await screen.findByText("Nothing matches.")).toBeVisible();
    expect(queries.map((query) => query.get("eventId"))).toEqual([EVENT_ID]);
  });
});
