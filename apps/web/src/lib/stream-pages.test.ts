import { describe, expect, it } from "vitest";

import { isStreamPage } from "./stream-pages";

describe("the pages that play a stream", () => {
  it("are the watch page and the operations room", () => {
    expect(isStreamPage("/e/autumn-launch/watch")).toBe(true);
    expect(isStreamPage("/events/0195f0a0/live")).toBe(true);
    expect(isStreamPage("/events/0195f0a0/live/")).toBe(true);
  });

  it("are no other page", () => {
    for (const path of [
      "/e/autumn-launch",
      "/events/0195f0a0",
      "/events/0195f0a0/report",
      "/events",
      "/events/0195f0a0/live/extra",
      "/live",
    ]) {
      expect(isStreamPage(path)).toBe(false);
    }
  });
});
