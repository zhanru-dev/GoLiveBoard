import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PanelTabs } from "./panel-tabs";

describe("PanelTabs in a panel of fixed height (the owner, December 2026)", () => {
  it("takes the height it is given, and lets each panel scroll, or fill it", () => {
    render(
      <PanelTabs
        label="Chat and questions"
        tabs={[
          { id: "chat", label: "Chat", layout: "fill", panel: <p>Chat</p> },
          { id: "polls", label: "Polls", panel: <p>Polls</p> },
        ]}
      />,
    );

    const tabs = screen.getByRole("tablist", { name: "Chat and questions" });
    expect(tabs.parentElement).toHaveClass(
      "flex",
      "min-h-0",
      "flex-1",
      "flex-col",
    );
    expect(tabs).toHaveClass("shrink-0");
    const [chat, polls] = screen.getAllByRole("tabpanel", { hidden: true });
    // The chat scrolls a part of itself, so its input stays in view.
    expect(chat).toHaveClass("min-h-0", "flex-1", "flex", "flex-col");
    expect(chat).not.toHaveClass("overflow-y-auto");
    expect(polls).toHaveClass("min-h-0", "flex-1", "overflow-y-auto");
  });
});
