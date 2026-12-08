"use client";

import { type RefObject, useLayoutEffect, useState } from "react";

/** Where the panel beside the picture is sticky, and the space kept below. */
const EDGE_PX = 16;
/** Below this, the panel would be too short to read: the page scrolls. */
const MIN_PX = 320;

/**
 * The height that fits an element between where it starts on the screen
 * and the screen's bottom, on screens matching `media`, else undefined (the
 * element's own classes decide). Kept up to date as the page scrolls and
 * the window resizes: a sticky panel grows to the screen once it sticks.
 *
 * The chat beside the picture, in the operations room and on the watch
 * page (the owner's newcomer test, 8 December 2026): sized to the whole
 * screen's height, its message box started 120 to 140 px below the bottom
 * of any desktop screen, behind the headers above it.
 */
export function useFitToScreen(
  ref: RefObject<HTMLElement | null>,
  media = "(min-width: 64rem)",
): number | undefined {
  const [height, setHeight] = useState<number>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    const wide = window.matchMedia(media);
    const measure = () => {
      if (!wide.matches) {
        setHeight(undefined);
        return;
      }
      const top = Math.max(element.getBoundingClientRect().top, EDGE_PX);
      setHeight(
        Math.max(MIN_PX, Math.floor(window.innerHeight - top - EDGE_PX)),
      );
    };
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("resize", soon);
    window.addEventListener("scroll", soon, { passive: true });
    wide.addEventListener("change", soon);
    // What loads above it (an incident, a notice) moves it down.
    const resized = new ResizeObserver(soon);
    resized.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", soon);
      window.removeEventListener("scroll", soon);
      wide.removeEventListener("change", soon);
      resized.disconnect();
    };
  }, [ref, media]);
  return height;
}
