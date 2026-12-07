/**
 * Just enough of HLS (RFC 8216) to tell a playing live stream from a
 * stopped or ended one (the owner's real-live test, December 2026: the
 * check passed for a playlist that had stopped changing, or that said the
 * stream had ended, while attendees saw a frozen picture).
 */

/** Every HLS playlist starts with this tag (RFC 8216 section 4.3.1.1). */
export function isHls(body: string): boolean {
  return body.trimStart().startsWith("#EXTM3U");
}

const lines = (body: string) =>
  body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

/**
 * A multivariant playlist's first variant, as an absolute URL; undefined
 * for a media playlist. Players start with one variant; if it does not
 * play, the stream does not play.
 */
export function firstVariant(body: string, base: string): string | undefined {
  const all = lines(body);
  const tag = all.findIndex((line) => line.startsWith("#EXT-X-STREAM-INF"));
  if (tag === -1) {
    return undefined;
  }
  const uri = all.slice(tag + 1).find((line) => !line.startsWith("#"));
  return uri === undefined ? undefined : new URL(uri, base).href;
}

export interface MediaPlaylist {
  /** `#EXT-X-ENDLIST`: no more segments will come. */
  readonly ended: boolean;
  /** `#EXT-X-PLAYLIST-TYPE:VOD`: a recording, which never changes. */
  readonly recording: boolean;
  /** `#EXT-X-TARGETDURATION`, in seconds: how often a live one changes. */
  readonly targetDurationS: number | null;
  /**
   * Where the playlist stands: its media sequence, its number of segments
   * and its last segment. A live playlist that plays changes it at least
   * every target duration.
   */
  readonly position: string;
}

export function readMediaPlaylist(body: string): MediaPlaylist {
  const all = lines(body);
  const value = (tag: string) =>
    all.find((line) => line.startsWith(`${tag}:`))?.slice(tag.length + 1);
  const segments = all.filter((line) => !line.startsWith("#"));
  const target = Number(value("#EXT-X-TARGETDURATION"));
  return {
    ended: all.includes("#EXT-X-ENDLIST"),
    recording: value("#EXT-X-PLAYLIST-TYPE") === "VOD",
    targetDurationS: Number.isFinite(target) && target > 0 ? target : null,
    position: [
      value("#EXT-X-MEDIA-SEQUENCE") ?? "0",
      String(segments.length),
      segments.at(-1) ?? "",
    ].join(" "),
  };
}
