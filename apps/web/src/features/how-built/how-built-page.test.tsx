import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  ARCHITECTURE_DOC,
  DECISIONS,
  EVIDENCE,
  onGitHub,
  REPOSITORY,
  ROLLBACK_RUNBOOK,
} from "./content";
import { HowBuiltPage } from "./how-built-page";

describe("HowBuiltPage", () => {
  it("links each claim to its evidence in the repository", () => {
    render(<HowBuiltPage />);

    const main = within(screen.getByRole("navigation", { name: "Main" }));
    expect(main.getByRole("link", { name: "GoLiveBoard" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(main.getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      REPOSITORY,
    );
    expect(
      screen.getByRole("link", { name: "/api/v1/openapi.json" }),
    ).toHaveAttribute("href", "/api/v1/openapi.json");
    expect(screen.getByRole("link", { name: "Architecture" })).toHaveAttribute(
      "href",
      onGitHub(ARCHITECTURE_DOC),
    );
    expect(
      screen
        .getAllByRole("link", { name: "The decision record" })
        .map((link) => link.getAttribute("href")),
    ).toEqual(DECISIONS.map((decision) => onGitHub(decision.record)));
    expect(screen.getByRole("link", { name: "The runbook" })).toHaveAttribute(
      "href",
      onGitHub(ROLLBACK_RUNBOOK),
    );
    for (const item of EVIDENCE) {
      expect(screen.getByRole("link", { name: item.title })).toHaveAttribute(
        "href",
        onGitHub(item.path),
      );
    }
  });

  it("ends with the way home, the source and the docs", () => {
    render(<HowBuiltPage />);

    const footer = within(screen.getByRole("contentinfo"));
    expect(footer.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(
      footer.getByRole("link", { name: "Source on GitHub" }),
    ).toHaveAttribute("href", REPOSITORY);
    expect(footer.getByRole("link", { name: "Docs" })).toHaveAttribute(
      "href",
      `${REPOSITORY}/tree/main/docs`,
    );
  });
});
