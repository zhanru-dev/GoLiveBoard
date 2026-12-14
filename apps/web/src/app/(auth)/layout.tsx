import Link from "next/link";
import type { ReactNode } from "react";

import { Logo } from "@/components/logo";
import { SITE_LINK, SiteHeader } from "@/components/site-header";
import { Providers } from "@/lib/providers";

/**
 * Sign-in, sign-up, password reset and invitations, as the design package
 * frames them: the site's header, then one card with the product on a dark
 * panel and the form beside it. On a phone the panel is a short band above
 * the form.
 */
export default function AuthLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Providers>
      <div className="min-h-dvh bg-card">
        <SiteHeader>
          <Link href="/how-its-built" className={SITE_LINK}>
            How it&apos;s built
          </Link>
          <Link href="/sign-in" className={SITE_LINK}>
            Sign in
          </Link>
        </SiteHeader>
        <div className="px-4 pb-10 sm:px-6 lg:px-28">
          <div className="mx-auto grid max-w-[1216px] overflow-hidden rounded-xl border lg:min-h-[825px] lg:grid-cols-[547fr_669fr]">
            <aside className="ink flex flex-col gap-2 bg-background px-[18px] py-7 text-foreground lg:gap-8 lg:p-[52px]">
              <Link
                href="/"
                className="hidden items-center gap-2.5 text-lg font-[720] tracking-[-0.02em] lg:flex"
              >
                <Logo className="size-8 bg-card" />
                GoLiveBoard
              </Link>
              <div className="flex flex-col gap-3 lg:mt-auto lg:max-w-[300px]">
                <p className="eyebrow hidden text-muted-foreground lg:block">
                  Live event operations
                </p>
                <p className="text-[22px] leading-tight font-[720] tracking-[-0.03em] lg:text-[40px]">
                  Every launch scored, every incident caught.
                </p>
                <p className="hidden leading-relaxed text-muted-foreground lg:block">
                  Launch Control tells you when an event is ready to go live;
                  the ops room keeps it under control while it runs.
                </p>
              </div>
              <dl className="mt-auto hidden max-w-sm gap-2.5 rounded-lg border bg-card p-4 text-sm lg:grid">
                <Criterion name="Stream reachable" points="25/25" passed />
                <Criterion name="Access policy" points="20/20" passed />
                <Criterion
                  name="Critical checks"
                  points="0/25"
                  passed={false}
                />
              </dl>
              <p className="text-xs text-muted-foreground">
                Prepare / Operate / Review
              </p>
            </aside>
            <main className="flex flex-col justify-center px-[18px] py-7 sm:px-10 lg:py-12">
              <div className="mx-auto grid w-full max-w-[400px] gap-6">
                {children}
              </div>
            </main>
          </div>
        </div>
      </div>
    </Providers>
  );
}

function Criterion({
  name,
  points,
  passed,
}: Readonly<{ name: string; points: string; passed: boolean }>) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${passed ? "bg-success" : "bg-live"}`}
      />
      <dt className="flex-1">{name}</dt>
      <dd className="text-muted-foreground tabular-nums">{points}</dd>
    </div>
  );
}
