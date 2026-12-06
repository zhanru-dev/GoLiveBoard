import Link from "next/link";
import type { AnchorHTMLAttributes } from "react";

import { isStreamPage } from "@/lib/stream-pages";

/**
 * A link to a page of the app. A page that plays a stream loads as a new
 * document, so its policy lets the stream play (lib/stream-pages.ts); any
 * other page opens in place.
 */
export function PageLink({
  href,
  ...props
}: Readonly<AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>) {
  return isStreamPage(new URL(href, "https://app.invalid").pathname) ? (
    <a href={href} {...props} />
  ) : (
    <Link href={href} {...props} />
  );
}
