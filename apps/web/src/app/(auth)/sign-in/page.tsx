import type { Metadata } from "next";
import { Suspense } from "react";

import { DemoSignIn } from "@/features/auth/demo-sign-in";
import { SignInForm } from "@/features/auth/sign-in-form";
import { AuthHeading } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  // Read when the page is rendered (every request), so one image serves the
  // demo environment and any other.
  const demoMode = process.env.DEMO_MODE === "true";
  return (
    <>
      <AuthHeading title="Sign in" lead="Sign in to your workspace." />
      {/* Suspense: the form reads the URL, which is only known in the browser. */}
      <Suspense>
        <SignInForm />
      </Suspense>
      {demoMode ? <DemoSignIn /> : null}
    </>
  );
}
