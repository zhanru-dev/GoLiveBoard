import type { Metadata } from "next";
import { Suspense } from "react";

import { ResetPasswordForm } from "@/features/auth/reset-password-form";
import { AuthHeading } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Choose a new password" };

export default function Page() {
  return (
    <>
      <AuthHeading
        title="Choose a new password"
        lead="You will sign in with it from now on."
      />
      {/* Suspense: the form reads the URL, which is only known in the browser. */}
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </>
  );
}
