import { describe, expect, it } from "vitest";

import { streamProvider } from "./stream-provider";

describe("streamProvider (#11)", () => {
  it.each([
    ["https://stream.mux.com/abc123.m3u8", "Mux", "https://dashboard.mux.com"],
    [
      "https://fcc3ddae59ed.us-west-2.playback.live-video.net/api/video/v1/x.m3u8",
      "Amazon IVS",
      "https://console.aws.amazon.com/ivs/",
    ],
    [
      "https://customer-f33zs165nr7gyfy4.cloudflarestream.com/6b9e/manifest/video.m3u8",
      "Cloudflare Stream",
      "https://dash.cloudflare.com/?to=/:account/stream",
    ],
    [
      "https://videodelivery.net/6b9e/manifest/video.m3u8",
      "Cloudflare Stream",
      "https://dash.cloudflare.com/?to=/:account/stream",
    ],
    [
      "https://live.api.video/li4pqNqGLvL.m3u8",
      "api.video",
      "https://dashboard.api.video",
    ],
  ])("knows %s", (url, name, stopUrl) => {
    expect(streamProvider(url)).toEqual({ name, stopUrl });
  });

  it("knows no other host, and no lookalike", () => {
    for (const url of [
      "https://cdn.example.com/live.m3u8",
      // The demo's sample video: a recording, nothing to stop.
      "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "https://stream.mux.com.evil.example/x.m3u8",
      "https://notapi.video/x.m3u8",
      "not a url",
    ]) {
      expect(streamProvider(url)).toBeUndefined();
    }
    expect(streamProvider(null)).toBeUndefined();
  });
});
