import { ExternalLink } from "lucide-react";

import { streamProvider } from "../live/stream-provider";

/**
 * #11 (the owner's walkthrough, December 2026): completing the event takes
 * the stream off attendees' screens, but not off the provider, which keeps
 * receiving it from the encoder, and may keep billing, until it is stopped
 * there. Said before completing, and after it while the stream still runs.
 */
export function StopStreamNote({
  streamUrl,
}: Readonly<{ streamUrl: string | null }>) {
  const provider = streamProvider(streamUrl);
  return (
    <div className="grid gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
      <p>
        Your encoder keeps sending the stream to{" "}
        {provider?.name ?? "your streaming provider"}, which may keep billing
        for it, until you stop it there.
      </p>
      <StopStreamLink streamUrl={streamUrl} />
    </div>
  );
}

/** Where to stop the stream: the provider's page, or what to do. */
export function StopStreamLink({
  streamUrl,
}: Readonly<{ streamUrl: string | null }>) {
  const provider = streamProvider(streamUrl);
  if (provider === undefined) {
    return <p>{"Stop it in your encoder, or in your provider's dashboard."}</p>;
  }
  return (
    <a
      href={provider.stopUrl}
      target="_blank"
      rel="noreferrer"
      className="inline-flex w-fit items-center gap-1 font-medium underline underline-offset-4"
    >
      Stop the stream at {provider.name}
      <ExternalLink aria-hidden="true" className="size-3.5" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
