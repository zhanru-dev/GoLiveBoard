import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import HomePage from "./page";

describe("HomePage", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("introduces the product with one main heading", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Know your event is ready before you go live.",
      }),
    ).toBeDefined();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("offers sign-up and sign-in outside the demo, and no demo", () => {
    vi.stubEnv("DEMO_MODE", "false");
    render(<HomePage />);

    expect(
      screen.getAllByRole("link", { name: "Create your workspace" })[0],
    ).toHaveAttribute("href", "/sign-up");
    expect(screen.queryByRole("button", { name: /Try the demo/ })).toBeNull();
  });

  it("puts the demo first in demo mode, and sign-up by invitation beside it", () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("SIGN_UP_CODE_REQUIRED", "true");
    render(<HomePage />);

    expect(
      screen.getAllByRole("button", { name: /Try the demo/ }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: "I have an invite code" }),
    ).toHaveAttribute("href", "/sign-up");
  });

  it("links its sections, the docs, how it is built and signing in", () => {
    vi.stubEnv("DEMO_MODE", "false");
    render(<HomePage />);

    const main = within(screen.getByRole("navigation", { name: "Main" }));
    const repository = "https://github.com/zhanru-dev/GoLiveBoard";
    for (const [name, href] of [
      ["GoLiveBoard", "/"],
      ["Product", "#features"],
      ["How it works", "#how"],
      ["Docs", `${repository}/tree/main/docs`],
      ["How it's built", "/how-its-built"],
      ["Sign in", "/sign-in"],
    ]) {
      expect(main.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    const resources = within(
      screen.getByRole("navigation", { name: "Resources" }),
    );
    expect(resources.getByRole("link", { name: "API" })).toHaveAttribute(
      "href",
      `${repository}/blob/main/docs/04-api-and-contracts.md`,
    );
    expect(
      within(screen.getByRole("navigation", { name: "Code" })).getByRole(
        "link",
        { name: "GitHub" },
      ),
    ).toHaveAttribute("href", repository);
  });
});
