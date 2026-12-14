import type { Metadata } from "next";
import { Suspense } from "react";

import { AcceptInvitation } from "@/features/auth/accept-invitation";
import { AuthHeading } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Join a workspace" };

export default function Page() {
  return (
    <>
      <AuthHeading
        title="Join a workspace"
        lead="Join the workspace you were invited to by email."
      />
      {/* Suspense: the form reads the URL, which is only known in the browser. */}
      <Suspense>
        <AcceptInvitation />
      </Suspense>
    </>
  );
}
