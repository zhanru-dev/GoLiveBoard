import type { Metadata } from "next";
import { Suspense } from "react";

import { VerifyAttendee } from "@/features/public/verify-attendee";

export const metadata: Metadata = {
  title: "Confirm your registration",
  robots: { index: false },
};

export default async function Page({
  params,
}: Readonly<{ params: Promise<{ slug: string }> }>) {
  const { slug } = await params;
  return (
    // A card in the middle (the design package's confirmation page).
    <section
      aria-labelledby="verify-heading"
      className="mx-auto grid w-full max-w-[538px] gap-4 rounded-lg border bg-card p-6 max-[560px]:p-4"
    >
      <p className="eyebrow text-muted-foreground">Registration</p>
      <h1 id="verify-heading" className="type-h1">
        Confirm your registration
      </h1>
      {/* Suspense: the token is in the URL fragment, known only in the browser. */}
      <Suspense>
        <VerifyAttendee slug={slug} />
      </Suspense>
    </section>
  );
}
