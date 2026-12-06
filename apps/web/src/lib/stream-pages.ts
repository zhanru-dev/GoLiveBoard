/**
 * The pages that play a stream: `/e/<slug>/watch` for attendees, and the
 * operations room, `/events/<id>/live`, which shows staff what they see.
 *
 * Their content security policy lets media come from any HTTPS origin
 * (proxy.ts), and a policy comes with the document. Next.js's client-side
 * navigation keeps the document, and so the policy of the page it came
 * from, which blocks the stream: these pages are always loaded as documents
 * (PageLink, goTo), and the operations room loads itself again if it was
 * reached another way (useStreamPolicy). Found in the real-live run,
 * December 2026: the room opened from the events list showed no picture.
 */
const STREAM_PAGES = [
  /^\/e\/[^/]+\/watch\/?$/,
  /^\/events\/[^/]+\/live\/?$/,
] as const;

export function isStreamPage(pathname: string): boolean {
  return STREAM_PAGES.some((page) => page.test(pathname));
}
