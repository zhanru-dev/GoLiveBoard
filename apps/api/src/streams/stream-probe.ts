import { SafeHttpError, type SafeHttpClient } from "../net/safe-http.js";
import {
  firstVariant,
  isHls,
  type MediaPlaylist,
  readMediaPlaylist,
} from "./domain/hls.js";

export interface ProbeResult {
  readonly ok: boolean;
  readonly httpStatus: number | null;
  readonly failure: string | null;
  /** The media playlist found, when the stream answered with one. */
  readonly media: MediaPlaylist | null;
}

/**
 * Fetches a manifest and decides whether the stream is reachable: a `2xx`
 * response whose body is an HLS playlist. A login page or an error page
 * served with `200` is a failure, because attendees could not play it.
 *
 * A multivariant playlist is followed to its first variant, whose media
 * playlist says whether the stream is live, ended or a recording, and
 * where it stands (judged against the previous check: playlist-verdict.ts).
 */
export async function probeStream(
  client: SafeHttpClient,
  url: string,
): Promise<ProbeResult> {
  try {
    const manifest = await fetchPlaylist(client, url, "");
    if (!manifest.ok) {
      return manifest;
    }
    const variant = firstVariant(manifest.body, manifest.url);
    if (variant === undefined) {
      return found(manifest.status, manifest.body);
    }
    const media = await fetchPlaylist(client, variant, "Variant playlist: ");
    return media.ok ? found(media.status, media.body) : media;
  } catch (error) {
    if (error instanceof SafeHttpError) {
      return {
        ok: false,
        httpStatus: null,
        failure: error.message,
        media: null,
      };
    }
    throw error;
  }
}

type Fetched =
  | { ok: true; status: number; body: string; url: string }
  | (ProbeResult & { ok: false });

async function fetchPlaylist(
  client: SafeHttpClient,
  url: string,
  prefix: string,
): Promise<Fetched> {
  const response = await client.get(url);
  if (response.status < 200 || response.status > 299) {
    return {
      ok: false,
      httpStatus: response.status,
      failure: `${prefix}HTTP ${String(response.status)}`,
      media: null,
    };
  }
  if (!isHls(response.body)) {
    return {
      ok: false,
      httpStatus: response.status,
      failure: `${prefix}The response is not an HLS playlist`,
      media: null,
    };
  }
  return {
    ok: true,
    status: response.status,
    body: response.body,
    url: response.url,
  };
}

function found(status: number, body: string): ProbeResult {
  return {
    ok: true,
    httpStatus: status,
    failure: null,
    media: readMediaPlaylist(body),
  };
}
