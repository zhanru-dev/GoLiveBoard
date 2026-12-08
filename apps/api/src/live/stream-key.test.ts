import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { watchedStreamKey } from "./stream-key.js";

const MAIN = "https://main.example.org/live.m3u8";
const BACKUP = "https://backup.example.org/live.m3u8";
const SINCE = new Date("2026-12-07T18:07:43.000Z");

const live = {
  status: "LIVE" as const,
  onHoldSince: null,
  onBackupSince: null,
  streamUrl: MAIN,
  backupStreamUrl: BACKUP,
};

describe("the name of the stream attendees watch", () => {
  const sha256 = (text: string) =>
    createHash("sha256").update(text).digest("hex");

  it("is the start of the watched URL's SHA-256, not the URL", () => {
    expect(watchedStreamKey(live)).toBe(sha256(MAIN).slice(0, 16));
    expect(watchedStreamKey({ ...live, onBackupSince: SINCE })).toBe(
      sha256(BACKUP).slice(0, 16),
    );
  });

  it("changes with the stream, and only with it", () => {
    const other = { ...live, streamUrl: "https://main.example.org/new.m3u8" };
    expect(watchedStreamKey(other)).not.toBe(watchedStreamKey(live));
    // The backup changes nothing for attendees on the main stream.
    expect(
      watchedStreamKey({ ...live, backupStreamUrl: "https://b.example.org/x" }),
    ).toBe(watchedStreamKey(live));
  });

  it("is null when attendees are given no stream", () => {
    expect(watchedStreamKey({ ...live, onHoldSince: SINCE })).toBeNull();
    expect(watchedStreamKey({ ...live, status: "READY" })).toBeNull();
  });
});
