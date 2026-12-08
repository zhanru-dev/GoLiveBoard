import { createHash } from "node:crypto";

import { type Streams, watchedStreamUrl } from "./domain/backup.js";

/**
 * Names the stream attendees are given without giving it away: the first
 * 16 hex digits of its URL's SHA-256, or null for none. `event.status`
 * carries it to every connection of the event, admitted or not yet, and a
 * watch page whose stream it no longer names fetches the new one: so a
 * stream changed while live reaches attendees without a reload.
 */
export function watchedStreamKey(event: Streams): string | null {
  const url = watchedStreamUrl(event);
  return url === null
    ? null
    : createHash("sha256").update(url).digest("hex").slice(0, 16);
}
