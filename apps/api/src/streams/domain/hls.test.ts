import { describe, expect, it } from "vitest";

import { firstVariant, isHls, readMediaPlaylist } from "./hls.js";

const LIVE = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:2
#EXT-X-MEDIA-SEQUENCE:1796594047
#EXTINF:2.000000,
live1796594047.ts
#EXTINF:2.000000,
live1796594048.ts
`;

describe("reading HLS playlists (FR-ST-2)", () => {
  it("knows a playlist by its first tag, after any blank space", () => {
    expect(isHls("\n  #EXTM3U\n")).toBe(true);
    expect(isHls("<html>Sign in</html>")).toBe(false);
  });

  it("finds a multivariant playlist's first variant, against where it was fetched", () => {
    const master = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720
720p/index.m3u8?token=abc
#EXT-X-STREAM-INF:BANDWIDTH=800000
https://cdn.example.com/480p.m3u8
`;

    expect(
      firstVariant(master, "https://stream.example.com/live/master.m3u8"),
    ).toBe("https://stream.example.com/live/720p/index.m3u8?token=abc");
    expect(
      firstVariant(LIVE, "https://stream.example.com/x.m3u8"),
    ).toBeUndefined();
  });

  it("reads where a live playlist stands", () => {
    expect(readMediaPlaylist(LIVE)).toEqual({
      ended: false,
      recording: false,
      targetDurationS: 2,
      position: "1796594047 2 live1796594048.ts",
    });
  });

  it("reads an ended live playlist and a recording", () => {
    expect(readMediaPlaylist(`${LIVE}#EXT-X-ENDLIST\n`)).toMatchObject({
      ended: true,
      recording: false,
    });
    expect(
      readMediaPlaylist(
        "#EXTM3U\r\n#EXT-X-PLAYLIST-TYPE:VOD\r\n#EXT-X-TARGETDURATION:10\r\n#EXTINF:10,\r\na.ts\r\n#EXT-X-ENDLIST\r\n",
      ),
    ).toEqual({
      ended: true,
      recording: true,
      targetDurationS: 10,
      position: "0 1 a.ts",
    });
  });

  it("has no target duration when the playlist gives none that makes sense", () => {
    expect(
      readMediaPlaylist("#EXTM3U\n#EXT-X-TARGETDURATION:abc\n").targetDurationS,
    ).toBeNull();
  });
});
