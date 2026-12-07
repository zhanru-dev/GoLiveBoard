"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { SignInRequest } from "@goliveboard/contracts";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";
import { safeNext } from "@/lib/safe-next";

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formError, setFormError] = useState("");
  // FR-AUTH-7: asked for once the password was right, for an account with
  // two-step verification on.
  const [askCode, setAskCode] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<SignInRequest>({ resolver: zodResolver(SignInRequest) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError("");
    try {
      await api("/auth/sign-in", {
        method: "POST",
        body: askCode ? values : { ...values, code: undefined },
      });
      router.replace(safeNext(searchParams.get("next")));
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.problem.code === "SECOND_FACTOR_REQUIRED") {
          setAskCode(true);
          // The field appears with this render: focus it once it is there.
          setTimeout(() => {
            setFocus("code");
          }, 0);
          return;
        }
        if (error.problem.code === "SECOND_FACTOR_INVALID") {
          setError("code", { message: "That code is not right." });
          return;
        }
      }
      setFormError(applyApiError(error, setError, ["email", "password"]));
    }
  });

  return (
    <form
      method="post"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="grid gap-4"
    >
      <FormAlert message={formError} />
      <FormField
        label="Email address"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <PasswordField
        label="Password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />
      {askCode ? (
        <FormField
          label="Code from your authenticator app"
          autoComplete="one-time-code"
          inputMode="numeric"
          hint="Two-step verification is on for this account. Lost your phone? Use one of your recovery codes."
          error={errors.code?.message}
          {...register("code")}
        />
      ) : null}
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="underline underline-offset-4">
          Forgotten your password?
        </Link>
        <Link href="/sign-up" className="underline underline-offset-4">
          Create an account
        </Link>
      </div>
    </form>
  );
}
