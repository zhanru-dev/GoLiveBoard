import { render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { describe, expect, it, vi } from "vitest";

import { PageLink } from "./page-link";

// Next.js's link navigates in place; marked, to tell it from a plain link.
vi.mock("next/link", () => ({
  default: (props: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a data-in-place="" {...props} />
  ),
}));

describe("PageLink (the real-live run, December 2026)", () => {
  it("loads a page that plays a stream as a document", () => {
    render(
      <>
        <PageLink href="/events/0195f0a0/live">Operations room</PageLink>
        <PageLink href="/e/autumn-launch/watch">Watch</PageLink>
      </>,
    );

    for (const name of ["Operations room", "Watch"]) {
      const link = screen.getByRole("link", { name });
      expect(link).not.toHaveAttribute("data-in-place");
    }
    expect(screen.getByRole("link", { name: "Watch" })).toHaveAttribute(
      "href",
      "/e/autumn-launch/watch",
    );
  });

  it("opens any other page in place, with what it was given", () => {
    render(
      <PageLink href="/events/0195f0a0/report" className="button">
        Report
      </PageLink>,
    );

    const link = screen.getByRole("link", { name: "Report" });
    expect(link).toHaveAttribute("data-in-place");
    expect(link).toHaveAttribute("href", "/events/0195f0a0/report");
    expect(link).toHaveClass("button");
  });
});
