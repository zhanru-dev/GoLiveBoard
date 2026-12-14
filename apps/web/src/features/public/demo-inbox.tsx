"use client";

import { DISCLOSURE, DISCLOSURE_SUMMARY } from "@/components/form-actions";
import { DemoInbox as DemoInboxBody } from "@goliveboard/contracts";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";

import { buttonVariants } from "@/components/ui/button-variants";
import { api } from "@/lib/api";
import { formatInZone } from "@/lib/time";

/**
 * The demo inbox (FR-AUTH-5): the mail for the attendees this browser
 * registered in the demo, which is never really sent.
 */
export function DemoInbox() {
  const inbox = useQuery({
    queryKey: ["demo-inbox"],
    queryFn: ({ signal }) =>
      api("/public/demo-inbox", { schema: DemoInboxBody, signal }),
    refetchInterval: 5_000,
  });

  if (inbox.isPending) {
    return <p role="status">Loading…</p>;
  }
  if (inbox.isError) {
    return <p role="alert">Could not load the inbox.</p>;
  }
  if (inbox.data.messages.length === 0) {
    return (
      <p>
        Nothing yet. Register for an event of the demo, and its emails appear
        here.
      </p>
    );
  }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <ol className="grid gap-4" aria-label="Messages">
      {inbox.data.messages.map((message) => (
        <li key={message.id} className="rounded-lg border bg-card p-6">
          <article aria-label={message.subject} className="grid gap-2">
            <h2 className="type-h3">{message.subject}</h2>
            <p className="text-sm text-muted-foreground">
              {formatInZone(message.receivedAt, zone)}
            </p>
            <p className="whitespace-pre-wrap break-words">
              <MessageText text={message.text} />
            </p>
            <FullLinks text={message.text} />
          </article>
        </li>
      ))}
    </ol>
  );
}

const LINK = /(https?:\/\/\S+)/;

/** What a link in our emails does, from its path on this site. */
export function linkLabel(url: string): string {
  const { pathname } = new URL(url);
  if (/^\/e\/[^/]+\/verify$/.test(pathname)) {
    return "Confirm and join";
  }
  if (/^\/e\/[^/]+$/.test(pathname)) {
    return "Open the event page";
  }
  if (pathname === "/reminders/unsubscribe") {
    return "Stop reminders";
  }
  return "Open the link";
}

function ownLinks(text: string): string[] {
  const origin = window.location.origin;
  return text.split(LINK).filter((part) => part.startsWith(`${origin}/`));
}

/**
 * The message, with links to this site as buttons named for what they do:
 * a raw verification link reads like debugging output, and a visitor should
 * see one clear action. Other text stays text: the messages are ours, but
 * nothing is rendered as HTML.
 */
function MessageText({ text }: Readonly<{ text: string }>) {
  const origin = window.location.origin;
  const parts = text.split(LINK);
  return parts.map((part, index) =>
    part.startsWith(`${origin}/`) ? (
      <a
        key={index}
        className={buttonVariants({ size: "lg", className: "my-1" })}
        href={part}
      >
        {linkLabel(part)}
      </a>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

/**
 * The links themselves, for whoever wants to see them: each token is in the
 * fragment (after "#"), which browsers never send to a server.
 */
function FullLinks({ text }: Readonly<{ text: string }>) {
  const links = ownLinks(text);
  if (links.length === 0) {
    return null;
  }
  return (
    <details className={DISCLOSURE}>
      <summary className={DISCLOSURE_SUMMARY}>Show the full links</summary>
      <ul className="grid gap-1 text-muted-foreground">
        {links.map((link) => (
          <li key={link} className="font-mono break-all">
            {link}
          </li>
        ))}
      </ul>
    </details>
  );
}
