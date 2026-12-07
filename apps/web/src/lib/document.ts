/**
 * Loading a page as a new document, rather than by Next.js's client-side
 * navigation (lib/stream-pages.ts says when). Its own module, so tests can
 * replace it: jsdom does not navigate.
 */
export function loadDocument(
  href: string,
  { replace = false }: { replace?: boolean } = {},
) {
  if (replace) {
    window.location.replace(href);
  } else {
    window.location.assign(href);
  }
}

export function reloadDocument() {
  window.location.reload();
}
