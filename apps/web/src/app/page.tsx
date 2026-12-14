import Link from "next/link";

import { SITE_LINK, SiteHeader } from "@/components/site-header";
import { Features } from "@/features/landing/features";
import { LaunchPreview } from "@/features/landing/launch-preview";
import { TryDemoButton } from "@/features/landing/try-demo-button";

const REPOSITORY = "https://github.com/zhanru-dev/GoLiveBoard";
const DOCS = `${REPOSITORY}/tree/main/docs`;
const ARCHITECTURE = `${REPOSITORY}/tree/main/docs/adr`;

const primary =
  "h-11 bg-primary px-4 text-[15px] text-primary-foreground hover:bg-primary/90";
const secondary =
  "inline-flex h-11 items-center rounded-lg border bg-card px-4 text-[15px] font-semibold hover:bg-canvas";

export default function HomePage() {
  // Read at request time, so one image serves every deployment.
  const demoMode = process.env.DEMO_MODE === "true";
  const codeRequired = process.env.SIGN_UP_CODE_REQUIRED === "true";
  // Beside the main call to action: in the demo, signing up (by invitation
  // where codes are set); elsewhere, signing in.
  const [secondHref, secondLabel] = demoMode
    ? [
        "/sign-up",
        codeRequired ? "I have an invite code" : "Create your workspace",
      ]
    : ["/sign-in", "Sign in"];

  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader>
        <span className="hidden md:contents">
          <a href="#features" className={SITE_LINK}>
            Product
          </a>
          <a href="#how" className={SITE_LINK}>
            How it works
          </a>
          <a href={DOCS} className={SITE_LINK}>
            Docs
          </a>
        </span>
        <Link href="/how-its-built" className={SITE_LINK}>
          How it&apos;s built
        </Link>
        <Link href="/sign-in" className={SITE_LINK}>
          Sign in
        </Link>
        {demoMode ? (
          // On a phone the hero's own button is just below.
          <span className="hidden sm:block">
            <TryDemoButton className="h-10 bg-primary px-4 text-sm whitespace-nowrap text-primary-foreground hover:bg-primary/90" />
          </span>
        ) : null}
      </SiteHeader>

      <main>
        <LaunchPreview
          intro={
            <>
              <p className="eyebrow text-primary">
                Live-event readiness and operations
              </p>
              <h1 className="text-5xl leading-[1.02] font-[760] tracking-[-0.045em] sm:text-6xl lg:text-[4.5rem]">
                Know your event is ready before you go live.
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
                GoLiveBoard scores every launch against what actually breaks
                live events: the stream, the access policy, the runbook. Then it
                runs the room while you’re on air.
              </p>
              <div className="flex flex-wrap gap-3">
                {demoMode ? (
                  <TryDemoButton arrow className={primary} />
                ) : (
                  <Link
                    href="/sign-up"
                    className={`inline-flex items-center rounded-lg font-semibold ${primary}`}
                  >
                    Create your workspace
                  </Link>
                )}
                <Link href={secondHref} className={secondary}>
                  {secondLabel}
                </Link>
              </div>
              {demoMode ? (
                <p className="-mt-3 text-xs text-muted-foreground">
                  No sign-up for the demo. Its data resets every night at 03:00
                  UK time.
                </p>
              ) : null}
            </>
          }
        />

        <Features />

        <section className="mx-auto max-w-6xl px-6 pb-20 sm:px-8">
          <div className="flex flex-wrap items-center gap-6 rounded-3xl bg-ink p-10 text-ink-foreground">
            <div className="flex flex-[1_1_26rem] flex-col gap-2">
              <h2 className="text-3xl font-bold tracking-tight text-white">
                See it run a launch.
              </h2>
              <p className="text-ink-muted">
                {demoMode
                  ? "Open the demo workspace as its Manager. No account, nothing to install."
                  : "Create a workspace and score your first event in minutes."}
              </p>
            </div>
            {demoMode ? (
              <TryDemoButton className="h-12 bg-background px-5 text-base text-foreground hover:bg-secondary" />
            ) : (
              <Link
                href="/sign-up"
                className="inline-flex h-12 items-center rounded-lg bg-background px-5 font-semibold text-foreground hover:bg-secondary"
              >
                Create your workspace
              </Link>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t bg-muted">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-10 px-6 py-11 text-sm sm:px-8">
          <div className="flex flex-[2_1_16rem] flex-col gap-2">
            <p className="text-base font-bold">GoLiveBoard</p>
            <p className="text-muted-foreground">
              Launch control for online events.
            </p>
            <p className="text-subtle-foreground">© 2026 GoLiveBoard</p>
          </div>
          <FooterColumn
            title="Product"
            links={[
              ["#features", "Features"],
              ["#how", "How it works"],
              ["/sign-in", "Sign in"],
            ]}
          />
          <FooterColumn
            title="Resources"
            links={[
              [DOCS, "Docs"],
              [`${REPOSITORY}/blob/main/docs/04-api-and-contracts.md`, "API"],
              ["/how-its-built", "How it's built"],
              [ARCHITECTURE, "Architecture decisions"],
            ]}
          />
          <FooterColumn
            title="Code"
            links={[
              [REPOSITORY, "GitHub"],
              [`${REPOSITORY}/tree/main/docs/runbooks`, "Runbooks"],
            ]}
          />
        </div>
      </footer>
    </div>
  );
}

function FooterColumn({
  title,
  links,
}: Readonly<{ title: string; links: readonly (readonly [string, string])[] }>) {
  return (
    <nav aria-label={title} className="flex flex-[1_1_8rem] flex-col gap-2">
      <p className="font-semibold">{title}</p>
      {links.map(([href, label]) => (
        <a
          key={href}
          href={href}
          className="text-muted-foreground hover:text-foreground"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
