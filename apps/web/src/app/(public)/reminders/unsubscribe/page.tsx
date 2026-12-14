import type { Metadata } from "next";
import { Suspense } from "react";

import { UnsubscribeForm } from "@/features/public/unsubscribe-form";

export const metadata: Metadata = {
  title: "Stop reminders",
  robots: { index: false },
};

export default function Page() {
  return (
    // A card in the middle (the design package's reminder page).
    <section
      aria-labelledby="unsubscribe-heading"
      className="mx-auto grid w-full max-w-[538px] gap-4 rounded-lg border bg-card p-6 max-[560px]:p-4"
    >
      <p className="eyebrow text-muted-foreground">Reminders</p>
      <h1 id="unsubscribe-heading" className="type-h1">
        Stop reminders
      </h1>
      <p className="text-muted-foreground">
        You will still be registered; only the reminder emails stop.
      </p>
      <Suspense>
        <UnsubscribeForm />
      </Suspense>
    </section>
  );
}
