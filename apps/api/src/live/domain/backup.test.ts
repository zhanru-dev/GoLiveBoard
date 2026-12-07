import { describe, expect, it } from "vitest";

import {
  BACKUP_CHECK_FRESH_MS,
  isOnBackup,
  movesToBackup,
  watchedStreamUrl,
} from "./backup.js";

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

describe("the stream attendees watch (FR-ST-5)", () => {
  it("is the main stream while live, and the backup once they are moved to it", () => {
    expect(watchedStreamUrl(live)).toBe(MAIN);
    expect(watchedStreamUrl({ ...live, onBackupSince: SINCE })).toBe(BACKUP);
    expect(isOnBackup({ ...live, onBackupSince: SINCE })).toBe(true);
  });

  it("is none on hold, before the event is live, or after it", () => {
    expect(
      watchedStreamUrl({ ...live, onBackupSince: SINCE, onHoldSince: SINCE }),
    ).toBeNull();
    expect(watchedStreamUrl({ ...live, status: "READY" })).toBeNull();
    expect(
      watchedStreamUrl({ ...live, status: "COMPLETED", onBackupSince: SINCE }),
    ).toBeNull();
    expect(
      isOnBackup({ ...live, status: "COMPLETED", onBackupSince: SINCE }),
    ).toBe(false);
  });

  it("is the main stream again once the backup is taken away", () => {
    const gone = { ...live, onBackupSince: SINCE, backupStreamUrl: null };
    expect(isOnBackup(gone)).toBe(false);
    expect(watchedStreamUrl(gone)).toBe(MAIN);
  });
});

describe("moving attendees to the backup when the main stream goes down (FR-ST-5)", () => {
  const now = new Date("2026-12-07T18:07:43.000Z");
  const good = { ok: true, checkedAt: new Date(now.getTime() - 30_000) };
  const input = {
    status: "LIVE" as const,
    onBackupSince: null,
    backupStreamUrl: BACKUP,
    latestBackupCheck: good,
    now,
  };

  it("moves them while live, with a backup that played just now", () => {
    expect(movesToBackup(input)).toBe(true);
    expect(
      movesToBackup({
        ...input,
        latestBackupCheck: {
          ok: true,
          checkedAt: new Date(now.getTime() - BACKUP_CHECK_FRESH_MS),
        },
      }),
    ).toBe(true);
  });

  it("does not move them to a backup that failed, was never checked, or was checked too long ago", () => {
    expect(
      movesToBackup({ ...input, latestBackupCheck: { ...good, ok: false } }),
    ).toBe(false);
    expect(movesToBackup({ ...input, latestBackupCheck: null })).toBe(false);
    expect(
      movesToBackup({
        ...input,
        latestBackupCheck: {
          ok: true,
          checkedAt: new Date(now.getTime() - BACKUP_CHECK_FRESH_MS - 1),
        },
      }),
    ).toBe(false);
  });

  it("does not move them before or after the event, without a backup, or when they are there already", () => {
    expect(movesToBackup({ ...input, status: "READY" })).toBe(false);
    expect(movesToBackup({ ...input, status: "COMPLETED" })).toBe(false);
    expect(movesToBackup({ ...input, backupStreamUrl: null })).toBe(false);
    expect(movesToBackup({ ...input, onBackupSince: SINCE })).toBe(false);
  });
});
