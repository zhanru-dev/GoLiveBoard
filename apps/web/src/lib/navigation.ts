"use client";

import { useEffect } from "react";

import { loadDocument, reloadDocument } from "./document";
import { isStreamPage } from "./stream-pages";

interface Router {
  push(href: string): void;
  replace(href: string): void;
}

/**
 * Goes to a page of the app: a stream page as a new document, so its
 * policy lets the stream play, and any other page in place.
 */
export function goTo(
  router: Router,
  href: string,
  { replace = false }: { replace?: boolean } = {},
) {
  if (isStreamPage(new URL(href, window.location.href).pathname)) {
    loadDocument(href, { replace });
  } else if (replace) {
    router.replace(href);
  } else {
    router.push(href);
  }
}

/**
 * On a stream page: loads it again if this document was loaded as another
 * page, whose policy blocks the stream. A safety net for a link that missed
 * PageLink; the document it loads passes, so it reloads once at most.
 */
export function useStreamPolicy() {
  useEffect(() => {
    const [loaded] = performance.getEntriesByType("navigation");
    if (loaded !== undefined && !isStreamPage(new URL(loaded.name).pathname)) {
      reloadDocument();
    }
  }, []);
}
