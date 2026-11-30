import { describe, expect, it } from "vitest";

import { type PollRow, toPoll } from "./poll-view.js";

const row = (version: number, counts: readonly number[]): PollRow => ({
  id: "0195f0a0-0000-7000-8000-0000000000a1",
  eventId: "0195f0a0-0000-7000-8000-0000000000e1",
  question: "Which demo next?",
  status: "OPEN",
  version,
  openedAt: new Date("2026-11-30T12:00:00Z"),
  closedAt: null,
  createdAt: new Date("2026-11-30T11:00:00Z"),
  options: counts.map((voteCount, index) => ({
    id: `0195f0a0-0000-7000-8000-00000000000${String(index)}`,
    label: `Option ${String(index + 1)}`,
    voteCount,
  })),
});

describe("toPoll", () => {
  it("counts the votes into the version, so it rises with every vote without writing the poll's row", () => {
    expect(toPoll(row(2, [0, 0])).version).toBe(2);
    expect(toPoll(row(2, [3, 1])).version).toBe(6);
    // Closing bumps the row once the votes have stopped.
    expect(toPoll(row(3, [3, 1])).version).toBe(7);
  });
});
