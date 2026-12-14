import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";

import { server } from "./server";

// Every HTTP request in a test must be answered by an MSW handler; an
// unexpected request fails the test instead of reaching the network.
beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});
afterEach(() => {
  server.resetHandlers();
  cleanup();
  vi.clearAllMocks();
});
afterAll(() => {
  server.close();
});

// jsdom has no matchMedia; the toaster uses it to follow the colour scheme.
// Only the current API is provided, not the deprecated addListener pair.
Object.defineProperty(window, "matchMedia", {
  configurable: true,
  value: (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as Partial<MediaQueryList> as MediaQueryList,
});

// jsdom has no ResizeObserver either; the chat panel follows the page with
// one (lib/use-fit-to-screen.ts). Nothing resizes in jsdom: it never calls.
Object.defineProperty(globalThis, "ResizeObserver", {
  configurable: true,
  value: class {
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
  },
});

// The App Router's hooks need a running Next.js app; tests use a fake router.
export const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() };
/** The path the fake router is on: "/" unless a test sets it. */
export const pathname = { current: "/" };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => pathname.current,
  useSearchParams: () => new URLSearchParams(),
}));

// jsdom does not lay out, so it has no scrollIntoView; All settings calls
// it to show the section asked for.
Element.prototype.scrollIntoView = () => {
  // Nothing to scroll in jsdom.
};
