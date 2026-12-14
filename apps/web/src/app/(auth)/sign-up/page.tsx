import type { Metadata } from "next";
import { Suspense } from "react";

import { SignUpForm } from "@/features/auth/sign-up-form";
import { AuthHeading } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Create your workspace" };

export default function Page() {
  // Read at request time, so one image serves every deployment. Compose sets
  // it when the API has invite codes; the codes never reach the web server.
  const codeRequired = process.env.SIGN_UP_CODE_REQUIRED === "true";
  return (
    <>
      <AuthHeading
        title="Create your workspace"
        lead="Set up your organisation's workspace and become its first Owner."
      />
      {/* Suspense: the form reads the URL, which is only known in the browser. */}
      <Suspense>
        <SignUpForm codeRequired={codeRequired} />
      </Suspense>
    </>
  );
}
