"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

/**
 * Signs in to the shared demo workspace and opens its events (FR-AUTH-5):
 * for the sign-in page and the home page's buttons.
 */
export function useDemoSignIn() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function signIn() {
    setError("");
    setPending(true);
    try {
      await api("/auth/demo", { method: "POST" });
      router.replace("/events");
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      setPending(false);
    }
  }

  return { signIn, pending, error };
}

/**
 * One-click sign-in to the shared demo workspace (FR-AUTH-5). The sign-in
 * page shows it only when the server runs in demo mode.
 */
export function DemoSignIn() {
  const { signIn, pending, error } = useDemoSignIn();

  return (
    <section
      aria-labelledby="demo-heading"
      className="grid gap-2 border-t pt-4"
    >
      <h2 id="demo-heading" className="text-sm font-[650]">
        Just looking?
      </h2>
      <p className="text-sm text-muted-foreground">
        Try GoLiveBoard in a shared demo workspace, no account needed. Anyone
        trying the demo sees what you enter, and it is reset every night.
      </p>
      <FormAlert message={error} />
      <Button
        type="button"
        variant="outline"
        className="mt-1 w-full"
        disabled={pending}
        onClick={() => void signIn()}
      >
        Try the demo
      </Button>
    </section>
  );
}
