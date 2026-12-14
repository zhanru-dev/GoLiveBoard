import type { ReactNode } from "react";

import { Logo } from "@/components/logo";

/**
 * Pages for attendees and the public: no staff session, no app shell, and
 * as little JavaScript as possible (the event page has a performance budget,
 * NFR-3).
 */
export default function PublicLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <>
      {/* The mark, as the design package puts it over the event page; a
          link home. No sign-in or demo here: attendees are the organiser's
          guests, not GoLiveBoard's customers. */}
      <header className="mx-auto flex w-full max-w-[1236px] items-center px-6 pt-5 [body:has([data-room])_&]:hidden">
        {/* A plain link, not next/link: the event page's script budget
            (NFR-3) has no room for the router's client code. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- NFR-3, above */}
        <a
          href="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight"
        >
          <Logo className="size-8" />
          GoLiveBoard
        </a>
      </header>
      {/* The event page, with the form beside the event, marks itself
          `data-split` and gets the room for it; the watch page is a room of
          its own (`data-room`), the whole width, without this header. */}
      <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-8 px-6 py-10 has-[[data-split]]:max-w-[1106px] has-[[data-room]]:max-w-none has-[[data-room]]:p-0">
        {children}
      </main>
    </>
  );
}
