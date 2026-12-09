"use client";

import type { PublicEventStatus, WatchInfo } from "@goliveboard/contracts";
import { LoaderCircle, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const HLS_TYPE = "application/vnd.apple.mpegurl";

/**
 * The stream once the event is live (FR-RN-1), the holding slate before,
 * and while the team holds the stream back (FR-RN-9). Safari plays HLS
 * itself; elsewhere hls.js is loaded, and only then: it is the page's
 * largest library.
 */
export function Player({
  status,
  onHold = false,
  streamUrl,
  liveSince = null,
  slate,
  title,
}: Readonly<{
  status: PublicEventStatus;
  /** Live, but the team shows the holding slate instead of the stream. */
  onHold?: boolean;
  streamUrl: string | null;
  /** When the event went live: a recording plays as if live from then. */
  liveSince?: string | null;
  slate: WatchInfo["slate"];
  title: string;
}>) {
  // Over: say so in place of the picture, never the slate, which may say
  // "starting soon" (the first-use report, December 2026: the player went
  // blank, and attendees took it for their own connection).
  if (status === "ENDED" || status === "CANCELLED") {
    return <Over status={status} />;
  }
  if (status === "LIVE" && !onHold && streamUrl !== null) {
    return (
      <StreamVideo
        url={streamUrl}
        liveSince={liveSince}
        slate={slate}
        title={title}
      />
    );
  }
  const caption = onHold ? HOLD_CAPTION : CAPTIONS[status];
  return (
    <figure className="relative grid aspect-video place-items-center overflow-hidden rounded-lg border bg-muted">
      {slate === null ? (
        <figcaption
          role={onHold ? "status" : undefined}
          className="p-6 text-center text-muted-foreground"
        >
          {caption}
        </figcaption>
      ) : (
        <>
          {/* A presigned link to object storage, not an optimisable asset. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slate.url}
            alt={`${title}: ${onHold ? "holding slate" : caption}`}
            className="size-full object-contain"
          />
          {onHold ? (
            // The slate may say "starting soon": over it, what is true now.
            <figcaption
              role="status"
              className="absolute inset-x-0 bottom-0 bg-black/70 px-4 py-2 text-center text-sm font-medium text-white"
            >
              {HOLD_CAPTION}
            </figcaption>
          ) : null}
        </>
      )}
    </figure>
  );
}

const HOLD_CAPTION = "We'll be right back. The stream continues here.";

/** Where the picture was, once the event is over. */
function Over({ status }: Readonly<{ status: "ENDED" | "CANCELLED" }>) {
  return (
    <figure className="grid aspect-video place-items-center rounded-lg border bg-muted p-6 text-center">
      <figcaption role="status" className="grid gap-2">
        <span className="text-xl font-semibold sm:text-2xl">
          {status === "ENDED"
            ? "The event has ended"
            : "The event has been cancelled"}
        </span>
        <span className="text-sm text-muted-foreground">
          {status === "ENDED"
            ? "Thank you for watching. The chat and questions stay here to read."
            : "Nothing will be streamed here."}
        </span>
      </figcaption>
    </figure>
  );
}

const CAPTIONS: Readonly<Record<PublicEventStatus, string>> = {
  UPCOMING: "The event has not started yet. The stream starts here.",
  LIVE: "The stream is starting.",
  ENDED: "The event has ended.",
  CANCELLED: "The event has been cancelled.",
};

/** Without progress for this long while it should play, the stream has stalled. */
export const STALL_MS = 10_000;
/** How often the picture's progress is looked at. */
export const WATCH_EVERY_MS = 2_000;
/**
 * After this many samples in a row with progress (10 s), the stream is
 * back: a reconnection that only replays a few seconds is not.
 */
export const SAMPLES_TO_RECOVER = 5;

/**
 * The wait before reconnection attempt `attempt` (0, 1, …): 2 s, doubling
 * to 10 s. Not longer: once the stream is back, an attendee waits at most
 * that long for the picture (a playlist request every 10 s is nothing to a
 * streaming provider).
 */
export function retryDelay(attempt: number): number {
  return Math.min(2_000 * 2 ** attempt, 10_000);
}

/**
 * Where a recording played as a live event stands now, in seconds: as if it
 * had started when the event went live, and started again each time it
 * reached its end (simulive, #12, the owner's walkthrough, December 2026:
 * the demo's 10.5-minute sample video started from 0 for each attendee and
 * stopped after 10.5 minutes while the event was live). Every attendee sees
 * the same moment, to within their clock.
 */
export function simulivePosition(
  liveSince: string,
  nowMs: number,
  durationS: number,
): number {
  const elapsedS = (nowMs - Date.parse(liveSince)) / 1000;
  return ((elapsedS % durationS) + durationS) % durationS;
}

/**
 * The live stream, reconnecting by itself (the owner's real-live test,
 * December 2026: when the encoder stopped, or the stream was unreachable
 * for a while, the picture froze without a word and stayed frozen once the
 * stream was back, until the page was reloaded). A picture that stops
 * moving while it should play, an error the player cannot get past, or a
 * live stream that ends (an encoder that stops ends its playlist) starts a
 * new connection after a wait that grows to 10 s; the attendee is told, and
 * the picture plays on as soon as the stream is live again. A stream that
 * was a recording from the start may end: that is not a failure.
 */
function StreamVideo({
  url,
  liveSince,
  slate,
  title,
}: Readonly<{
  url: string;
  liveSince: string | null;
  slate: WatchInfo["slate"];
  title: string;
}>) {
  const video = useRef<HTMLVideoElement>(null);
  // Each value is one connection; a new one reconnects.
  const [connection, setConnection] = useState(0);
  const [reconnecting, setReconnecting] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const attempts = useRef(0);
  // Once the stream has played live, its end means the encoder stopped.
  const wasLive = useRef(false);
  // The attendee's own sound setting while the cover keeps the picture
  // quiet; null while there is no cover.
  const ownMuted = useRef<boolean | null>(null);
  // Whether the picture is muted now: it starts so (browsers play only a
  // muted video by themselves), and the attendee may change it.
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const element = video.current;
    if (element === null) {
      return;
    }
    const follow = () => {
      setMuted(element.muted);
    };
    element.addEventListener("volumechange", follow);
    return () => {
      element.removeEventListener("volumechange", follow);
    };
  }, []);

  // Under the cover, each new connection may replay the last seconds of a
  // stream that has stopped: silent, as well as hidden (the owner's third
  // live run on a phone, sound on: the sound came and went under the cover).
  // The attendee's own setting comes back with the picture.
  useEffect(() => {
    const element = video.current;
    if (element === null) {
      return;
    }
    if (reconnecting) {
      ownMuted.current ??= element.muted;
      element.muted = true;
    } else if (ownMuted.current !== null) {
      element.muted = ownMuted.current;
      ownMuted.current = null;
    }
  }, [reconnecting]);

  useEffect(() => {
    const element = video.current;
    if (element === null) {
      return;
    }
    let disposed = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let detach: (() => void) | undefined;
    // Whether this connection found the stream live.
    let liveHere = false;
    const reconnect = () => {
      if (disposed || retry !== undefined) {
        return;
      }
      setReconnecting(true);
      retry = setTimeout(() => {
        setConnection((count) => count + 1);
      }, retryDelay(attempts.current));
      attempts.current += 1;
    };
    /**
     * The stream turned out ended on this connection: live before, it has
     * stopped, so its last minutes are not played again; wait for it.
     */
    const stoppedHere = () => wasLive.current && !liveHere;

    if (element.canPlayType(HLS_TYPE) === "") {
      void import("hls.js").then(({ default: Hls }) => {
        if (disposed) {
          return;
        }
        if (!Hls.isSupported()) {
          setUnsupported(true);
          return;
        }
        // No worker: the page's CSP runs scripts with its nonce only.
        const hls = new Hls({ enableWorker: false });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            reconnect();
          }
        });
        hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => {
          if (data.details.live) {
            liveHere = true;
            wasLive.current = true;
          } else if (stoppedHere()) {
            hls.stopLoad();
            reconnect();
          }
        });
        hls.loadSource(url);
        hls.attachMedia(element);
        detach = () => {
          hls.destroy();
        };
      });
    } else {
      // Safari plays HLS itself; setting the source again reconnects.
      element.src = url;
      const failed = () => {
        reconnect();
      };
      const loaded = () => {
        if (element.duration === Infinity) {
          liveHere = true;
          wasLive.current = true;
        } else if (stoppedHere()) {
          element.pause();
          reconnect();
        }
      };
      element.addEventListener("error", failed);
      element.addEventListener("loadedmetadata", loaded);
      detach = () => {
        element.removeEventListener("error", failed);
        element.removeEventListener("loadedmetadata", loaded);
      };
    }

    const ended = () => {
      if (wasLive.current) {
        reconnect();
      }
    };
    element.addEventListener("ended", ended);
    // A recording played as a live event: from where the event stands, and
    // round again at its end, until the event ends.
    const placed = () => {
      const duration = element.duration;
      // A live stream is not placed: hls.js gives one a finite duration
      // (its window), and its playlist has said it is live by then.
      if (
        liveSince === null ||
        wasLive.current ||
        !Number.isFinite(duration) ||
        duration <= 0
      ) {
        return;
      }
      element.loop = true;
      element.currentTime = simulivePosition(liveSince, Date.now(), duration);
    };
    element.addEventListener("loadedmetadata", placed);
    let last = element.currentTime;
    let stillSince = Date.now();
    let moving = 0;
    const watch = setInterval(() => {
      if (element.currentTime !== last) {
        last = element.currentTime;
        stillSince = Date.now();
        moving += 1;
        if (moving >= SAMPLES_TO_RECOVER) {
          attempts.current = 0;
          setReconnecting(false);
        }
        return;
      }
      moving = 0;
      // Ended: handled above. Paused by the attendee, or autoplay was
      // refused: not a stall.
      if (element.ended || element.paused) {
        stillSince = Date.now();
        return;
      }
      if (Date.now() - stillSince >= STALL_MS) {
        reconnect();
      }
    }, WATCH_EVERY_MS);

    return () => {
      disposed = true;
      clearInterval(watch);
      if (retry !== undefined) {
        clearTimeout(retry);
      }
      element.removeEventListener("ended", ended);
      element.removeEventListener("loadedmetadata", placed);
      detach?.();
    };
  }, [url, liveSince, connection]);

  return (
    <div className="grid gap-2">
      <div className="relative">
        <video
          ref={video}
          controls
          autoPlay
          muted
          playsInline
          aria-label={`${title}: live stream`}
          className="aspect-video w-full rounded-lg bg-black"
        />
        {reconnecting ? <PausedCover slate={slate} /> : null}
        {muted && !reconnecting ? (
          // A reloaded page starts muted again, and the player's own
          // control is small on a phone (the owner's third live run,
          // December 2026: the sound had to be found again).
          <button
            type="button"
            onClick={() => {
              const element = video.current;
              if (element !== null) {
                element.muted = false;
                void element.play().catch(() => undefined);
              }
            }}
            className="absolute top-2 left-2 inline-flex min-h-8 items-center gap-1.5 rounded-md bg-black/70 px-2.5 text-sm font-medium text-white hover:bg-black/80 focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:outline-none"
          >
            <VolumeX aria-hidden="true" className="size-4 shrink-0" />
            Turn the sound on
          </button>
        ) : null}
      </div>
      {unsupported ? (
        <p role="alert" className="text-sm text-destructive">
          This browser cannot play the stream. Try a recent version of Chrome,
          Edge, Firefox or Safari.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Over the picture while it reconnects (the owner's real-live test on an
 * Android phone, December 2026: during the outage each new connection
 * replayed the last few seconds, so the picture stuttered, then went black
 * as the stream came back, and the attendee reloaded; the words below it
 * went unseen). The holding slate, or black, with what is happening on it.
 * The picture carries on underneath and shows again once the stream is
 * back for real.
 */
function PausedCover({ slate }: Readonly<{ slate: WatchInfo["slate"] }>) {
  return (
    <div
      data-testid="paused-cover"
      className="absolute inset-0 grid place-items-center overflow-hidden rounded-lg bg-black"
    >
      {slate === null ? null : (
        // A presigned link to object storage, not an optimisable asset.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={slate.url}
          alt=""
          className="absolute inset-0 size-full object-contain"
        />
      )}
      <p
        role="status"
        className={
          slate === null
            ? "relative flex items-center gap-2 px-4 text-center text-sm font-medium text-white"
            : "absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/70 px-4 py-2 text-sm font-medium text-white"
        }
      >
        <LoaderCircle
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
        />
        The broadcast has paused. Reconnecting by itself: no need to reload.
      </p>
    </div>
  );
}
