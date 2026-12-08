"use client";

import type { EventDetail } from "@goliveboard/contracts";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { useAccessPolicy } from "./access-policy-section";
import type { LaunchControl } from "./use-launch-control";

const noSubscription = () => () => undefined;

/**
 * The link attendees use, in full and one click from the clipboard, with
 * what they do with it, once the event is ready or live (the owner's
 * newcomer test, 8 December 2026: live, they did not know how to invite
 * anyone; the link was only a tab and a line under All settings).
 */
export function ShareWithAttendees({
  control,
  event,
  onShowAudience,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  /** Opens Audience in place; without it, a link to Launch Control's. */
  onShowAudience?: () => void;
}>) {
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => "",
  );
  const policy = useAccessPolicy(control.workspaceId, event.id).data;
  const link = `${origin}/e/${event.slug}`;
  const audience =
    onShowAudience === undefined ? (
      <Link href={`/events/${event.id}#audience`} className="underline">
        Audience
      </Link>
    ) : (
      <button
        type="button"
        className="min-h-11 underline"
        onClick={onShowAudience}
      >
        Audience
      </button>
    );
  return (
    <section
      aria-labelledby="share-heading"
      className="grid gap-2 rounded-xl border p-4"
    >
      <h2 id="share-heading" className="font-semibold">
        Share with attendees
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <input
          readOnly
          aria-label="The attendees' link"
          value={link}
          className="h-9 min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 font-mono text-sm"
          onFocus={(focus) => {
            focus.currentTarget.select();
          }}
        />
        <Button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(link).then(
              () => toast.success("Link copied, ready to send."),
              () => toast.error("Could not copy the link: select it and copy."),
            );
          }}
        >
          Copy link
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Attendees open it, register with their name and email, confirm the email
        we send them, then watch.
        {policy?.mode === "EMAIL_DOMAIN" ? (
          <>
            {" "}
            Only addresses at {policy.allowedDomains.join(", ")} can register.
          </>
        ) : null}
        {policy?.mode === "INVITE_ONLY" ? (
          <> Only invited addresses can register: add them under {audience}.</>
        ) : null}
      </p>
    </section>
  );
}
