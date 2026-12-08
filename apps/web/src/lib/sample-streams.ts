/**
 * Free public HLS streams to try GoLiveBoard without a broadcast (the
 * owner's newcomer test, 8 December 2026: they had to ask for a link).
 * Run by others, not by GoLiveBoard: if one goes, replace it here. The
 * stream settings and the help page both read this list.
 */
export const SAMPLE_STREAMS = [
  {
    kind: "A recording",
    by: "Mux",
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    note: "Played as if live from when the event goes live.",
  },
  {
    kind: "A live stream",
    by: "Unified Streaming",
    url: "https://demo.unified-streaming.com/k8s/live/stable/scte35.isml/.m3u8",
    note: "Live around the clock.",
  },
] as const;
