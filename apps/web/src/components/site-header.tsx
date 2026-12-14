import Link from "next/link";
import type { ReactNode } from "react";

import { Logo } from "@/components/logo";

/** A link of the site's header: the package's blue text links. */
export const SITE_LINK =
  "inline-flex min-h-11 items-center px-1 text-sm whitespace-nowrap text-primary underline-offset-4 hover:underline";

/**
 * The header of the pages outside the app (home, how it's built, signing
 * in): the mark, a link home, and the page's links on the right.
 */
export function SiteHeader({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <header>
      <nav
        aria-label="Main"
        className="mx-auto flex min-h-20 max-w-[1236px] flex-wrap items-center gap-x-6 gap-y-1 px-6 py-3"
      >
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 text-lg font-[720] tracking-[-0.02em]"
        >
          <Logo className="size-8" />
          GoLiveBoard
        </Link>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          {children}
        </div>
      </nav>
    </header>
  );
}
