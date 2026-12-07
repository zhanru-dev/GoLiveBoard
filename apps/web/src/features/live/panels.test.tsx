import type { ChatMessage } from "@goliveboard/contracts";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderScreen } from "@/testing/render";

import { ChatPanel, SHOWN_MESSAGES } from "./chat-panel";
import { QuestionsPanel } from "./questions-panel";

describe("ChatPanel", () => {
  it("sends what is typed, shows removed messages as such, and offers a retry", async () => {
    const onSend = vi.fn();
    const onRetry = vi.fn();
    renderScreen(
      <ChatPanel
        messages={[
          {
            id: "10000000-0000-4000-8000-000000000001",
            sequence: 1,
            author: { kind: "STAFF", name: "Grace" },
            body: "",
            deleted: true,
            createdAt: "2026-11-15T12:00:00.000Z",
          },
        ]}
        pending={[{ clientMessageId: "c1", body: "Mine", failed: true }]}
        onSend={onSend}
        onRetry={onRetry}
      />,
    );
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Your message"), "  Hello  ");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(onSend).toHaveBeenCalledWith("Hello");
    expect(onRetry).toHaveBeenCalledWith("c1");
    expect(screen.getByText("Message removed by a moderator.")).toBeVisible();
    expect(screen.getByText("(team)")).toBeVisible();
    // Attendees moderate nothing.
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
  });

  it("says why the viewer cannot write instead of showing the form", () => {
    renderScreen(
      <ChatPanel
        messages={[]}
        pending={[]}
        onSend={vi.fn()}
        onRetry={vi.fn()}
        disabledReason="The event has ended."
      />,
    );

    expect(screen.queryByLabelText("Your message")).toBeNull();
    expect(screen.getByText("The event has ended.")).toBeVisible();
  });

  it("is titled, unless a tab already names it", () => {
    const props = {
      messages: [],
      pending: [],
      onSend: vi.fn(),
      onRetry: vi.fn(),
    };
    const { unmount } = renderScreen(<ChatPanel {...props} />);
    expect(screen.getByRole("heading", { name: "Chat" })).not.toHaveClass(
      "sr-only",
    );
    unmount();

    renderScreen(<ChatPanel {...props} titled={false} />);
    // Still named for screen readers, where the tab does not reach.
    expect(screen.getByRole("heading", { name: "Chat" })).toHaveClass(
      "sr-only",
    );
  });
});

describe("the chat log following new messages (the owner's walkthrough, December 2026)", () => {
  const message = (sequence: number): ChatMessage => ({
    id: `10000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    sequence,
    author: { kind: "ATTENDEE", name: "Ada" },
    body: `Message ${String(sequence)}`,
    deleted: false,
    createdAt: "2026-11-15T12:00:00.000Z",
  });
  const messages = (count: number) =>
    Array.from({ length: count }, (_, index) => message(index + 1));
  const props = { pending: [], onSend: vi.fn(), onRetry: vi.fn() };

  /** jsdom lays nothing out: the log's heights are given here. */
  function lay(log: HTMLElement, height: { content: number; view: number }) {
    Object.defineProperty(log, "scrollHeight", {
      configurable: true,
      get: () => height.content,
    });
    Object.defineProperty(log, "clientHeight", {
      configurable: true,
      get: () => height.view,
    });
  }

  it("shows the newest message, and follows new ones while the reader is at the end", () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(10)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    const height = { content: 1000, view: 300 };
    lay(log, height);
    rerender(<ChatPanel {...props} messages={messages(11)} />);
    expect(log.scrollTop).toBe(1000);

    height.content = 1100;
    rerender(<ChatPanel {...props} messages={messages(12)} />);

    expect(log.scrollTop).toBe(1100);
    expect(screen.queryByRole("button", { name: /new message/ })).toBeNull();
  });

  it("keeps the place of a reader who scrolled up, and counts what arrived", async () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(10)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    const height = { content: 1000, view: 300 };
    lay(log, height);
    log.scrollTop = 200;
    fireEvent.scroll(log);

    height.content = 1200;
    rerender(<ChatPanel {...props} messages={messages(12)} />);

    expect(log.scrollTop).toBe(200);
    const pill = screen.getByRole("button", { name: "2 new messages" });

    await userEvent.click(pill);

    expect(log.scrollTop).toBe(1200);
    expect(screen.queryByRole("button", { name: /new message/ })).toBeNull();
  });

  it("stops counting once the reader is back at the end by themselves", () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(10)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    const height = { content: 1000, view: 300 };
    lay(log, height);
    log.scrollTop = 200;
    fireEvent.scroll(log);
    rerender(<ChatPanel {...props} messages={messages(11)} />);
    expect(screen.getByRole("button", { name: "1 new message" })).toBeVisible();

    log.scrollTop = 690;
    fireEvent.scroll(log);

    expect(screen.queryByRole("button", { name: /new message/ })).toBeNull();
  });

  it("shows the writer what they sent, even scrolled up", async () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(10)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    const height = { content: 1000, view: 300 };
    lay(log, height);
    log.scrollTop = 200;
    fireEvent.scroll(log);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Your message"), "Mine");
    await user.click(screen.getByRole("button", { name: "Send" }));
    height.content = 1050;
    rerender(
      <ChatPanel
        {...props}
        messages={messages(10)}
        pending={[{ clientMessageId: "c1", body: "Mine", failed: false }]}
      />,
    );

    expect(log.scrollTop).toBe(1050);
  });
});

describe("the chat log's size (the owner, December 2026)", () => {
  const message = (sequence: number): ChatMessage => ({
    id: `20000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    sequence,
    author: { kind: "ATTENDEE", name: "Ada" },
    body: `Message ${String(sequence)}`,
    deleted: false,
    createdAt: "2026-11-15T12:00:00.000Z",
  });
  const messages = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => message(from + index));
  const props = { pending: [], onSend: vi.fn(), onRetry: vi.fn() };
  const shownTexts = () =>
    screen
      .getAllByRole("listitem")
      .map((item) => item.textContent.replace("Ada", ""));

  it("shows the newest messages only while following, however many there are", () => {
    render(<ChatPanel {...props} messages={messages(1, 500)} />);

    const texts = shownTexts();
    expect(texts).toHaveLength(SHOWN_MESSAGES);
    expect(texts[0]).toBe(`Message ${String(500 - SHOWN_MESSAGES + 1)}`);
    expect(texts.at(-1)).toBe("Message 500");
  });

  it("keeps what a reader scrolled up to, adds what arrives below, and goes back to the newest after", async () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(1, 300)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    Object.defineProperty(log, "scrollHeight", { get: () => 5000 });
    Object.defineProperty(log, "clientHeight", { get: () => 300 });
    log.scrollTop = 100;
    fireEvent.scroll(log);

    rerender(<ChatPanel {...props} messages={messages(1, 350)} />);

    const texts = shownTexts();
    expect(texts[0]).toBe("Message 101");
    expect(texts.at(-1)).toBe("Message 350");
    expect(texts).toHaveLength(250);
    expect(
      screen.getByRole("button", { name: "50 new messages" }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "50 new messages" }),
    );

    expect(shownTexts()).toHaveLength(SHOWN_MESSAGES);
    expect(shownTexts()[0]).toBe("Message 151");
  });

  it("counts what arrived by order, not by how many are kept", () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(1, 300)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    Object.defineProperty(log, "scrollHeight", { get: () => 5000 });
    Object.defineProperty(log, "clientHeight", { get: () => 300 });
    log.scrollTop = 100;
    fireEvent.scroll(log);

    // As many as before, all newer: the oldest were let go.
    rerender(<ChatPanel {...props} messages={messages(11, 310)} />);

    expect(
      screen.getByRole("button", { name: "10 new messages" }),
    ).toBeInTheDocument();
  });

  it("can be scrolled from the keyboard", () => {
    render(<ChatPanel {...props} messages={messages(1, 3)} />);

    expect(screen.getByRole("log", { name: "Chat messages" })).toHaveAttribute(
      "tabindex",
      "0",
    );
  });

  it("has a height of its own, or the height its panel leaves, never the messages'", () => {
    const { rerender } = render(
      <ChatPanel {...props} messages={messages(1, 3)} />,
    );
    const log = screen.getByRole("log", { name: "Chat messages" });
    expect(log).toHaveClass("h-96", "overflow-y-auto");
    expect(log.className).not.toMatch(/max-h/);

    rerender(<ChatPanel {...props} messages={messages(1, 3)} fill />);

    expect(log).toHaveClass("h-full", "overflow-y-auto");
    expect(log.parentElement).toHaveClass("min-h-0", "flex-1");
  });
});

describe("QuestionsPanel", () => {
  const base = {
    author: { kind: "ATTENDEE" as const, name: "Ada" },
    pinSlot: null,
    answer: null,
    mergedIntoId: null,
    version: 1,
    createdAt: "2026-11-15T12:00:00.000Z",
  };

  it("votes for published questions only, showing the viewer's own vote", async () => {
    const onVote = vi.fn();
    renderScreen(
      <QuestionsPanel
        questions={[
          {
            ...base,
            id: "20000000-0000-4000-8000-000000000001",
            body: "Open",
            status: "PUBLISHED",
            voteCount: 3,
            votedByMe: true,
          },
          {
            ...base,
            id: "20000000-0000-4000-8000-000000000002",
            body: "Mine",
            status: "PENDING",
            voteCount: 0,
            mine: true,
          },
        ]}
        onVote={onVote}
        onAsk={vi.fn().mockResolvedValue(true)}
      />,
    );
    const user = userEvent.setup();

    const voteButton = screen.getByRole("button", { name: "Vote for: Open" });
    expect(voteButton).toHaveAttribute("aria-pressed", "true");
    await user.click(voteButton);

    expect(onVote).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Vote for: Mine" })).toBeNull();
    expect(screen.getByText(/Waiting for a moderator · Yours/)).toBeVisible();
  });

  it("shows the team's written answer under the question", () => {
    renderScreen(
      <QuestionsPanel
        questions={[
          {
            ...base,
            id: "20000000-0000-4000-8000-000000000004",
            body: "When does it ship?",
            status: "ANSWERED",
            voteCount: 2,
            answer: {
              body: "Next week, to everyone.",
              answeredAt: "2026-11-15T12:05:00.000Z",
            },
          },
        ]}
        onVote={vi.fn()}
        onAsk={vi.fn()}
      />,
    );

    const item = screen.getByRole("listitem");
    expect(item).toHaveTextContent("Answer from the team");
    expect(item).toHaveTextContent("Next week, to everyone.");
  });

  it("shows its author a question merged into another, without a vote button", () => {
    renderScreen(
      <QuestionsPanel
        questions={[
          {
            ...base,
            id: "20000000-0000-4000-8000-000000000003",
            body: "Merged",
            status: "PUBLISHED",
            voteCount: 0,
            mine: true,
            mergedIntoId: "20000000-0000-4000-8000-000000000001",
          },
        ]}
        onVote={vi.fn()}
        onAsk={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Vote for: Merged" }),
    ).toBeNull();
    expect(screen.getByText(/Merged with a similar question/)).toBeVisible();
  });

  it("scrolls its list under the form in a panel of fixed height", () => {
    render(<QuestionsPanel questions={[]} onAsk={vi.fn()} fill />);

    expect(screen.getByRole("list", { name: "Questions" })).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
    );
  });

  it("asks, and keeps the text when the question was not stored", async () => {
    const onAsk = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    renderScreen(
      <QuestionsPanel questions={[]} onAsk={onAsk} error="Too many requests" />,
    );
    const user = userEvent.setup();
    const field = screen.getByLabelText("Your question");

    await user.type(field, "Why?");
    await user.click(screen.getByRole("button", { name: "Ask" }));
    expect(field).toHaveValue("Why?");
    await user.click(screen.getByRole("button", { name: "Ask" }));

    expect(field).toHaveValue("");
    expect(onAsk).toHaveBeenCalledWith("Why?");
    expect(screen.getByRole("alert")).toHaveTextContent("Too many requests");
  });
});
