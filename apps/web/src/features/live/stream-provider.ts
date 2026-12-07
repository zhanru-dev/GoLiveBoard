/**
 * The streaming provider a playback URL belongs to, and where to stop its
 * stream (#11, the owner's walkthrough, December 2026). GoLiveBoard plays
 * any provider's HLS URL and controls none of them (ADR-0009), so stopping
 * is done at the provider; most have no address that stops a stream, so
 * this is the page where it is stopped. Unknown providers: undefined.
 */
export interface StreamProvider {
  readonly name: string;
  readonly stopUrl: string;
}

const PROVIDERS: readonly {
  readonly hosts: RegExp;
  readonly provider: StreamProvider;
}[] = [
  {
    hosts: /^stream\.mux\.com$/,
    provider: { name: "Mux", stopUrl: "https://dashboard.mux.com" },
  },
  {
    hosts: /\.live-video\.net$/,
    provider: {
      name: "Amazon IVS",
      stopUrl: "https://console.aws.amazon.com/ivs/",
    },
  },
  {
    hosts: /^(videodelivery\.net|customer-[a-z0-9]+\.cloudflarestream\.com)$/,
    provider: {
      name: "Cloudflare Stream",
      stopUrl: "https://dash.cloudflare.com/?to=/:account/stream",
    },
  },
  {
    hosts: /(^|\.)api\.video$/,
    provider: { name: "api.video", stopUrl: "https://dashboard.api.video" },
  },
];

export function streamProvider(
  url: string | null | undefined,
): StreamProvider | undefined {
  if (url === null || url === undefined) {
    return undefined;
  }
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
  return PROVIDERS.find(({ hosts }) => hosts.test(host))?.provider;
}
