import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFitToScreen } from "./use-fit-to-screen";

function Panel() {
  const ref = useRef<HTMLElement>(null);
  const height = useFitToScreen(ref);
  return (
    <aside
      ref={ref}
      aria-label="Panel"
      data-height={height === undefined ? "" : String(height)}
    />
  );
}

describe("useFitToScreen", () => {
  let top = 0;
  let wide = true;
  const listeners = new Set<() => void>();

  beforeEach(() => {
    top = 0;
    wide = true;
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(768);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ top }) as DOMRect,
    );
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          get matches() {
            return wide;
          },
          media: query,
          addEventListener: (_: string, listener: () => void) =>
            listeners.add(listener),
          removeEventListener: (_: string, listener: () => void) =>
            listeners.delete(listener),
        }) as unknown as MediaQueryList,
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
      callback();
      return 0;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    listeners.clear();
  });

  const height = () => screen.getByLabelText("Panel").dataset.height;

  it("fits the panel between where it starts and the bottom of the screen", () => {
    top = 140;

    render(<Panel />);

    // 768 - 140 - 16 below.
    expect(height()).toBe("612");
  });

  it("grows to the screen as it sticks, while the page scrolls", () => {
    top = 140;
    render(<Panel />);

    top = -200;
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    // Stuck 16 px from the top: 768 - 16 - 16.
    expect(height()).toBe("736");
  });

  it("follows the window's height", () => {
    top = 140;
    render(<Panel />);

    vi.spyOn(window, "innerHeight", "get").mockReturnValue(900);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(height()).toBe("744");
  });

  it("never goes below a height a chat can be read in", () => {
    top = 600;

    render(<Panel />);

    expect(height()).toBe("320");
  });

  it("leaves a narrow screen to the panel's own height", () => {
    top = 140;
    wide = false;

    render(<Panel />);

    expect(height()).toBe("");
  });
});
