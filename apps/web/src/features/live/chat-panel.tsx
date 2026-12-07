"use client";

import type { ChatMessage } from "@goliveboard/contracts";
import {
  type SyntheticEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { PublicButton } from "../public/public-ui";
import type { PendingMessage } from "./use-live";

const MAX_LENGTH = 1_000;
/** This close to the end of the log, the reader is at the end. */
const AT_END_PX = 24;

/**
 * The log follows new messages while the reader is at its end, and keeps
 * their place once they have scrolled up, counting what arrived since (the
 * owner's walkthrough, December 2026: new messages waited below the visible
 * part of the log until the reader scrolled).
 */
function useFollow(count: number) {
  const log = useRef<HTMLDivElement>(null);
  // How many messages there were when the reader left the end; undefined
  // while they are at it.
  const [leftAt, setLeftAt] = useState<number>();
  const following = useRef(true);
  const toEnd = useCallback(() => {
    const element = log.current;
    if (element !== null) {
      element.scrollTop = element.scrollHeight;
    }
  }, []);

  useLayoutEffect(() => {
    following.current = leftAt === undefined;
  });
  useLayoutEffect(() => {
    if (following.current) {
      toEnd();
    }
  }, [count, toEnd]);
  // Shown again (a tab), or resized: still at the end.
  useEffect(() => {
    const element = log.current;
    if (element === null || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      if (following.current) {
        toEnd();
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [toEnd]);

  return {
    logRef: log,
    unseen: leftAt === undefined ? 0 : count - leftAt,
    onScroll: () => {
      const element = log.current;
      if (element === null) {
        return;
      }
      const atEnd =
        element.scrollHeight - element.scrollTop - element.clientHeight <
        AT_END_PX;
      if (atEnd) {
        setLeftAt(undefined);
      } else if (leftAt === undefined) {
        setLeftAt(count);
      }
    },
    /** Back to the newest message, following again. */
    jump: () => {
      following.current = true;
      setLeftAt(undefined);
      toEnd();
    },
  };
}

/** Live chat (FR-RN-2), for attendees and staff alike. */
export function ChatPanel({
  messages,
  pending,
  onSend,
  onRetry,
  onDelete,
  disabledReason,
  titled = true,
}: Readonly<{
  messages: readonly ChatMessage[];
  pending: readonly PendingMessage[];
  onSend: (body: string) => void;
  onRetry: (clientMessageId: string) => void;
  /** Moderators only (FR-RN-3). */
  onDelete?: (message: ChatMessage) => void;
  /** Why this viewer cannot write now; undefined when they can. */
  disabledReason?: string;
  /** False where a tab already names it: the heading is for screen readers. */
  titled?: boolean;
}>) {
  const [draft, setDraft] = useState("");
  const { logRef, unseen, onScroll, jump } = useFollow(
    messages.length + pending.length,
  );

  function submit(form: SyntheticEvent) {
    form.preventDefault();
    const body = draft.trim();
    if (body !== "") {
      // Whoever writes sees what they wrote.
      jump();
      onSend(body);
      setDraft("");
    }
  }

  return (
    <section aria-labelledby="chat-heading" className="grid gap-3">
      <h2
        id="chat-heading"
        className={titled ? "text-lg font-semibold" : "sr-only"}
      >
        Chat
      </h2>
      {/* The log announces new messages; the list inside keeps them a list. */}
      <div className="relative">
        <div
          ref={logRef}
          role="log"
          aria-label="Chat messages"
          onScroll={onScroll}
          className="max-h-96 overflow-y-auto rounded-lg border p-3"
        >
          <ol className="grid gap-2">
            {messages.length === 0 && pending.length === 0 ? (
              <li className="text-sm text-muted-foreground">
                No messages yet.
              </li>
            ) : null}
            {messages.map((message) => (
              <li key={message.id} className="grid gap-0.5 text-sm">
                <span className="font-medium">
                  {message.author.name}
                  {message.author.kind === "STAFF" ? (
                    <span className="ml-1 text-xs text-muted-foreground">
                      (team)
                    </span>
                  ) : null}
                </span>
                {message.deleted ? (
                  <span className="text-muted-foreground italic">
                    Message removed by a moderator.
                  </span>
                ) : (
                  <span className="whitespace-pre-wrap">{message.body}</span>
                )}
                {onDelete !== undefined && !message.deleted ? (
                  <button
                    type="button"
                    className="justify-self-start text-xs underline"
                    onClick={() => {
                      onDelete(message);
                    }}
                  >
                    Delete message from {message.author.name}
                  </button>
                ) : null}
              </li>
            ))}
            {pending.map((message) => (
              <li
                key={message.clientMessageId}
                className="grid gap-0.5 text-sm text-muted-foreground"
              >
                <span className="whitespace-pre-wrap">{message.body}</span>
                {message.failed ? (
                  <span>
                    Not sent.{" "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        onRetry(message.clientMessageId);
                      }}
                    >
                      Try again
                    </button>
                  </span>
                ) : (
                  <span>Sending…</span>
                )}
              </li>
            ))}
          </ol>
        </div>
        {unseen > 0 ? (
          <button
            type="button"
            onClick={jump}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground shadow"
          >
            {unseen === 1 ? "1 new message" : `${String(unseen)} new messages`}{" "}
            <span aria-hidden="true">↓</span>
          </button>
        ) : null}
      </div>
      {disabledReason === undefined ? (
        <form method="post" onSubmit={submit} className="flex gap-2">
          <label htmlFor="chat-message" className="sr-only">
            Your message
          </label>
          <input
            id="chat-message"
            value={draft}
            maxLength={MAX_LENGTH}
            autoComplete="off"
            onChange={(change) => {
              setDraft(change.target.value);
            }}
            className="h-8 w-0 min-w-0 grow rounded-lg border border-input bg-transparent px-2.5 text-base md:text-sm"
          />
          <PublicButton type="submit" disabled={draft.trim() === ""}>
            Send
          </PublicButton>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">{disabledReason}</p>
      )}
    </section>
  );
}
