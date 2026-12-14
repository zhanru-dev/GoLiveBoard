import type { Metadata } from "next";
import { Suspense } from "react";

import { ForgotPasswordForm } from "@/features/auth/forgot-password-form";
import { AuthHeading } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Reset your password" };

export default function Page() {
  return (
    <>
      <AuthHeading
        title="Reset your password"
        lead="We email you a link to choose a new one."
      />
      {/* Suspense: the form reads the URL, which is only known in the browser. */}
      <Suspense>
        <ForgotPasswordForm />
      </Suspense>
    </>
  );
}
