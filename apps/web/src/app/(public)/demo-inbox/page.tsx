import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DemoInbox } from "@/features/public/demo-inbox";
import { Providers } from "@/lib/providers";

export const metadata: Metadata = {
  title: "Demo inbox",
  robots: { index: false },
};

/** Demo mode only (FR-AUTH-5), like the API route behind it. */
export default function Page() {
  if (process.env.DEMO_MODE !== "true") {
    notFound();
  }
  return (
    <Providers>
      <div className="grid gap-1.5">
        <p className="eyebrow text-muted-foreground">Shared demo</p>
        <h1 className="type-h1">Demo inbox</h1>
      </div>
      <p className="-mt-4 text-muted-foreground">
        In the demo no email is really sent. The messages for the attendees you
        registered from this browser appear here, newest first.
      </p>
      <DemoInbox />
    </Providers>
  );
}
