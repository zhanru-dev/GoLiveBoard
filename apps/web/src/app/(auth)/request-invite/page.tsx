import type { Metadata } from "next";
import Link from "next/link";

import { RequestInviteForm } from "@/features/auth/request-invite-form";

export const metadata: Metadata = { title: "Ask for an invite code" };

export default function Page() {
  // Read at request time, as the sign-up page does.
  const codeRequired = process.env.SIGN_UP_CODE_REQUIRED === "true";
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        Ask for an invite code
      </h1>
      {codeRequired ? (
        <RequestInviteForm />
      ) : (
        <p>
          No code is needed here.{" "}
          <Link href="/sign-up" className="underline underline-offset-4">
            Create your workspace
          </Link>
        </p>
      )}
    </>
  );
}
