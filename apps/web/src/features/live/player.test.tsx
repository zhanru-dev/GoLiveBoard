import { act, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";

import {
  Player,
  retryDelay,
  SAMPLES_TO_RECOVER,
  simulivePosition,
  STALL_MS,
  WATCH_EVERY_MS,
} from "./player";

const fake = vi.hoisted(() => {
  type Handler = (event: string, data: unknown) => void;
  /** hls.js as the player uses it: one instance per connection. */
  class FakeHls {
    static supported = true;
    static readonly Events = { ERROR: "hlsError", LEVEL_LOADED: "levelLoaded" };
    static readonly instances: FakeHls[] = [];
    static isSupported(): boolean {
      return FakeHls.supported;
    }
    url: string | undefined;
    destroyed = false;
    stopped = false;
    private readonly handlers = new Map<string, Handler>();
    constructor() {
      FakeHls.instances.push(this);
    }
    on(event: string, handler: Handler): void {
      this.handlers.set(event, handler);
    }
    loadSource(url: string): void {
      this.url = url;
    }
    attachMedia(): void {
      // The fake plays nothing; the test moves the playhead.
    }
    stopLoad(): void {
      this.stopped = true;
    }
    destroy(): void {
      this.destroyed = true;
    }
    /** An error hls.js cannot get past by itself. */
    fail(): void {
      this.handlers.get("hlsError")?.("hlsError", { fatal: true });
    }
    /** The playlist arrived: live, or ended (`#EXT-X-ENDLIST`). */
    loaded(live: boolean): void {
      this.handlers.get("levelLoaded")?.("levelLoaded", { details: { live } });
    }
  }
  return { FakeHls };
});
vi.mock("hls.js", () => ({ default: fake.FakeHls }));

const STREAM = "https://video.example.org/live.m3u8";
const connections = fake.FakeHls.instances;
let playhead = 0;
let paused = false;
let ended = false;
let canPlayType: MockInstance<HTMLMediaElement["canPlayType"]>;

beforeEach(() => {
  vi.useFakeTimers();
  connections.length = 0;
  fake.FakeHls.supported = true;
  playhead = 0;
  paused = false;
  ended = false;
  vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(
    () => playhead,
  );
  vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(
    () => paused,
  );
  vi.spyOn(HTMLMediaElement.prototype, "ended", "get").mockImplementation(
    () => ended,
  );
  canPlayType = vi
    .spyOn(HTMLMediaElement.prototype, "canPlayType")
    .mockReturnValue("");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const SLATE = {
  url: "https://assets.example.org/slate.png",
  expiresAt: "2026-12-07T20:00:00.000Z",
};

async function start(slate: { url: string; expiresAt: string } | null = null) {
  render(
    <Player status="LIVE" streamUrl={STREAM} slate={slate} title="Launch" />,
  );
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

/** Lets `ms` pass, with the picture moving or not. */
async function pass(ms: number, moving: boolean) {
  for (let elapsed = 0; elapsed < ms; elapsed += WATCH_EVERY_MS) {
    if (moving) {
      playhead += WATCH_EVERY_MS / 1000;
    }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WATCH_EVERY_MS);
      await vi.dynamicImportSettled();
    });
  }
}

describe("the live stream's player (the owner's real-live test, December 2026)", () => {
  it("reconnects by itself when the picture stops, says so, and plays on once the stream is back", async () => {
    await start();
    await pass(10_000, true);
    expect(screen.queryByRole("status")).toBeNull();

    // The encoder stops: the picture freezes.
    await pass(STALL_MS, false);

    expect(screen.getByRole("status")).toHaveTextContent(
      "The broadcast has paused. Reconnecting",
    );
    await pass(retryDelay(0), false);
    expect(connections).toHaveLength(2);
    expect(connections[0]?.destroyed).toBe(true);
    expect(connections[1]?.url).toBe(STREAM);
    // A few seconds of picture (an old one, replayed) is not the stream
    // back yet.
    await pass(6_000, true);
    expect(screen.getByRole("status")).toHaveTextContent("Reconnecting");
    // Ten seconds of it is: no reload needed.
    await pass(4_000, true);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("covers the picture while it reconnects, with the holding slate, until the stream is back", async () => {
    await start(SLATE);
    await pass(10_000, true);
    expect(screen.queryByTestId("paused-cover")).toBeNull();

    await pass(STALL_MS, false);

    // Over the picture, not under it: the picture may replay old seconds
    // or go black while it reconnects.
    const cover = screen.getByTestId("paused-cover");
    expect(cover.previousElementSibling).toBe(
      screen.getByLabelText(/live stream/),
    );
    expect(cover).toHaveClass("absolute", "inset-0");
    expect(cover).toContainElement(screen.getByRole("status"));
    expect(cover.querySelector("img")).toHaveAttribute("src", SLATE.url);
    // An old picture replayed underneath does not lift it.
    await pass(retryDelay(0), false);
    await pass(6_000, true);
    expect(screen.getByTestId("paused-cover")).toBeInTheDocument();
    await pass(4_000, true);
    expect(screen.queryByTestId("paused-cover")).toBeNull();
  });

  it("keeps the replayed seconds quiet under the cover, then gives the attendee their sound back", async () => {
    await start(SLATE);
    const picture = screen.getByLabelText<HTMLVideoElement>(/live stream/);
    expect(picture.muted).toBe(true);
    await pass(10_000, true);
    // The attendee turns the sound on.
    picture.muted = false;

    await pass(STALL_MS, false);
    expect(screen.getByTestId("paused-cover")).toBeInTheDocument();
    expect(picture.muted).toBe(true);
    await pass(retryDelay(0), false);
    await pass(6_000, true);
    expect(picture.muted).toBe(true);

    await pass(4_000, true);
    expect(screen.queryByTestId("paused-cover")).toBeNull();
    expect(picture.muted).toBe(false);
  });

  it("offers to turn the sound on while the picture plays muted, and not once it is on", async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    await start();
    const picture = screen.getByLabelText<HTMLVideoElement>(/live stream/);
    const offer = screen.getByRole("button", { name: "Turn the sound on" });
    expect(picture.muted).toBe(true);

    act(() => {
      offer.click();
    });
    await pass(WATCH_EVERY_MS, true);

    expect(picture.muted).toBe(false);
    expect(play).toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Turn the sound on" }),
    ).toBeNull();

    // Muted again from the player's own controls: offered again.
    picture.muted = true;
    await pass(WATCH_EVERY_MS, true);
    expect(
      screen.getByRole("button", { name: "Turn the sound on" }),
    ).toBeInTheDocument();
  });

  it("keeps the offer out of the way under the cover", async () => {
    await start();
    await pass(10_000, true);

    await pass(STALL_MS, false);

    expect(screen.getByTestId("paused-cover")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Turn the sound on" }),
    ).toBeNull();
  });

  it("leaves a picture the attendee kept muted muted after the cover", async () => {
    await start();
    const picture = screen.getByLabelText<HTMLVideoElement>(/live stream/);
    await pass(10_000, true);

    await pass(STALL_MS, false);
    await pass(retryDelay(0), false);
    await pass(SAMPLES_TO_RECOVER * WATCH_EVERY_MS, true);

    expect(screen.queryByTestId("paused-cover")).toBeNull();
    expect(picture.muted).toBe(true);
  });

  it("covers the picture in black, with the words, when there is no slate", async () => {
    await start();
    await pass(10_000, true);

    await pass(STALL_MS, false);

    const cover = screen.getByTestId("paused-cover");
    expect(cover.querySelector("img")).toBeNull();
    expect(cover).toHaveTextContent(
      "The broadcast has paused. Reconnecting by itself: no need to reload.",
    );
  });

  it("waits for a live stream that ended at the encoder, without playing its last minutes again", async () => {
    await start();
    connections[0]?.loaded(true);
    await pass(10_000, true);

    // The encoder stops: its playlist ends, and the picture plays to its end.
    connections[0]?.loaded(false);
    expect(connections[0]?.stopped).toBe(false);
    paused = true;
    ended = true;
    act(() => {
      screen.getByLabelText(/live stream/).dispatchEvent(new Event("ended"));
    });

    expect(screen.getByRole("status")).toHaveTextContent("Reconnecting");
    await pass(retryDelay(0), false);
    // Still ended: not played again, and tried again later.
    connections[1]?.loaded(false);
    expect(connections[1]?.stopped).toBe(true);
    await pass(retryDelay(1), false);
    expect(connections).toHaveLength(3);
    // Live again.
    paused = false;
    ended = false;
    connections[2]?.loaded(true);
    await pass(SAMPLES_TO_RECOVER * WATCH_EVERY_MS, true);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("lets a recording that was never live play to its end", async () => {
    await start();
    connections[0]?.loaded(false);
    await pass(10_000, true);

    paused = true;
    ended = true;
    act(() => {
      screen.getByLabelText(/live stream/).dispatchEvent(new Event("ended"));
    });
    await pass(3 * STALL_MS, false);

    expect(connections).toHaveLength(1);
    expect(connections[0]?.stopped).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("reconnects after an error it cannot get past, without blaming the browser", async () => {
    await start();
    await pass(4_000, true);

    act(() => {
      connections[0]?.fail();
    });

    expect(screen.getByRole("status")).toHaveTextContent("Reconnecting");
    expect(screen.queryByText(/browser/)).toBeNull();
    await pass(retryDelay(0), false);
    expect(connections).toHaveLength(2);
  });

  it("leaves a picture the attendee paused alone", async () => {
    await start();
    await pass(4_000, true);

    paused = true;
    await pass(3 * STALL_MS, false);

    expect(connections).toHaveLength(1);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("waits longer between attempts while the stream stays away, up to 10 seconds", async () => {
    expect([0, 1, 2, 3, 4].map(retryDelay)).toEqual([
      2_000, 4_000, 8_000, 10_000, 10_000,
    ]);
    await start();
    await pass(STALL_MS, false);
    await pass(retryDelay(0), false);
    expect(connections).toHaveLength(2);

    // Still nothing: the next attempt waits twice as long.
    await pass(STALL_MS, false);
    await pass(retryDelay(0), false);
    expect(connections).toHaveLength(2);
    await pass(retryDelay(1) - retryDelay(0), false);
    expect(connections).toHaveLength(3);
  });

  it("says when the browser itself cannot play the stream", async () => {
    fake.FakeHls.supported = false;

    await start();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This browser cannot play the stream",
    );
  });

  it("reconnects Safari's own player by setting the stream again", async () => {
    canPlayType.mockReturnValue("maybe");
    const sources: string[] = [];
    vi.spyOn(HTMLMediaElement.prototype, "src", "set").mockImplementation(
      (value: string) => {
        sources.push(value);
      },
    );
    await start();
    expect(sources).toEqual([STREAM]);

    act(() => {
      screen.getByLabelText(/live stream/).dispatchEvent(new Event("error"));
    });
    await pass(retryDelay(0), false);

    expect(sources).toEqual([STREAM, STREAM]);
    expect(connections).toHaveLength(0);
  });
});

describe("once the event is over (the first-use report, December 2026)", () => {
  const SLATE = {
    url: "https://assets.example.com/slate.png",
    expiresAt: "2026-12-01T17:05:00.000Z",
  };

  it.each([
    ["ENDED", "The event has ended", "Thank you for watching"],
    ["CANCELLED", "The event has been cancelled", "Nothing will be streamed"],
  ] as const)(
    "says %s where the picture was, never the slate",
    (status, title, more) => {
      render(
        <Player
          status={status}
          streamUrl={STREAM}
          slate={SLATE}
          title="Launch"
        />,
      );

      expect(document.querySelector("video")).toBeNull();
      // The slate may say "starting soon".
      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.getByRole("status")).toHaveTextContent(title);
      expect(screen.getByRole("status")).toHaveTextContent(more);
    },
  );
});

describe("the holding slate in place of the stream (FR-RN-9)", () => {
  const SLATE = {
    url: "https://assets.example.com/slate.png",
    expiresAt: "2026-12-01T17:05:00.000Z",
  };

  it("shows the slate, saying the stream comes back here, and plays nothing", () => {
    render(
      <Player
        status="LIVE"
        onHold
        streamUrl={STREAM}
        slate={SLATE}
        title="Launch"
      />,
    );

    expect(document.querySelector("video")).toBeNull();
    expect(
      screen.getByRole("img", { name: "Launch: holding slate" }),
    ).toHaveAttribute("src", SLATE.url);
    // Over the slate, which may say "starting soon": what is true now.
    expect(screen.getByRole("status")).toHaveTextContent(
      "We'll be right back. The stream continues here.",
    );
  });

  it("says so without a slate too", () => {
    render(
      <Player
        status="LIVE"
        onHold
        streamUrl={null}
        slate={null}
        title="Launch"
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "We'll be right back. The stream continues here.",
    );
  });
});

describe("a recording played as a live event (simulive, #12)", () => {
  const LIVE_SINCE = "2026-12-01T17:00:00.000Z";
  let duration = 635;
  let placedAt: number[] = [];

  beforeEach(() => {
    duration = 635;
    placedAt = [];
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(
      () => duration,
    );
    vi.spyOn(
      HTMLMediaElement.prototype,
      "currentTime",
      "set",
    ).mockImplementation((seconds: number) => {
      placedAt.push(seconds);
    });
  });

  async function startAt(now: string, liveSince: string | null = LIVE_SINCE) {
    vi.setSystemTime(new Date(now));
    render(
      <Player
        status="LIVE"
        streamUrl={STREAM}
        liveSince={liveSince}
        slate={null}
        title="Launch"
      />,
    );
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    return screen.getByLabelText<HTMLVideoElement>(/live stream/);
  }

  it("starts where the event stands, and goes round again at the end", async () => {
    // 700 s after going live: once round the 635 s video, and 65 s in.
    const video = await startAt("2026-12-01T17:11:40.000Z");
    connections[0]?.loaded(false);

    act(() => {
      video.dispatchEvent(new Event("loadedmetadata"));
    });

    expect(placedAt).toEqual([65]);
    expect(video.loop).toBe(true);
  });

  it("puts every attendee at the same moment, whenever they arrive", () => {
    expect(
      simulivePosition(LIVE_SINCE, Date.parse("2026-12-01T17:00:30.000Z"), 635),
    ).toBe(30);
    expect(
      simulivePosition(LIVE_SINCE, Date.parse("2026-12-01T17:21:10.000Z"), 635),
    ).toBe(0);
    // A clock a little behind the server's: still within the video.
    expect(
      simulivePosition(LIVE_SINCE, Date.parse("2026-12-01T16:59:58.000Z"), 635),
    ).toBe(633);
  });

  it("leaves a live stream alone", async () => {
    const video = await startAt("2026-12-01T17:11:40.000Z");
    connections[0]?.loaded(true);
    // hls.js gives a live stream a finite duration: its window.
    duration = 30;

    act(() => {
      video.dispatchEvent(new Event("loadedmetadata"));
    });

    expect(placedAt).toEqual([]);
    expect(video.loop).toBe(false);
  });

  it("plays a recording from its start when the event's start is not known", async () => {
    const video = await startAt("2026-12-01T17:11:40.000Z", null);
    connections[0]?.loaded(false);

    act(() => {
      video.dispatchEvent(new Event("loadedmetadata"));
    });

    expect(placedAt).toEqual([]);
    expect(video.loop).toBe(false);
  });
});
