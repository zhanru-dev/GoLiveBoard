import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadDocument, reloadDocument } from "./document";
import { goTo, useStreamPolicy } from "./navigation";

vi.mock("./document", () => ({
  loadDocument: vi.fn(),
  reloadDocument: vi.fn(),
}));

const router = { push: vi.fn(), replace: vi.fn() };

describe("goTo (the real-live run, December 2026)", () => {
  it("loads a stream page as a document", () => {
    goTo(router, "/events/0195f0a0/live");
    goTo(router, "/e/autumn-launch/watch", { replace: true });

    expect(loadDocument).toHaveBeenNthCalledWith(1, "/events/0195f0a0/live", {
      replace: false,
    });
    expect(loadDocument).toHaveBeenNthCalledWith(2, "/e/autumn-launch/watch", {
      replace: true,
    });
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("goes to any other page in place", () => {
    goTo(router, "/events/0195f0a0/report");
    goTo(router, "/events/0195f0a0#runbook", { replace: true });

    expect(router.push).toHaveBeenCalledWith("/events/0195f0a0/report");
    expect(router.replace).toHaveBeenCalledWith("/events/0195f0a0#runbook");
    expect(loadDocument).not.toHaveBeenCalled();
  });
});

describe("useStreamPolicy", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function loadedAs(url: string) {
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([
      { name: url } as PerformanceNavigationTiming,
    ]);
  }

  it("loads the page again if the document was another page's", () => {
    loadedAs("https://goliveboard.example/events");

    renderHook(() => {
      useStreamPolicy();
    });

    expect(reloadDocument).toHaveBeenCalledTimes(1);
  });

  it("leaves a page loaded as a stream page", () => {
    loadedAs("https://goliveboard.example/events/0195f0a0/live");

    renderHook(() => {
      useStreamPolicy();
    });

    expect(reloadDocument).not.toHaveBeenCalled();
  });
});
