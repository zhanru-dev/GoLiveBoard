"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PasswordResetRequest } from "@goliveboard/contracts";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/form-alert";
import { FormActions } from "@/components/form-actions";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordResetRequest>({
    resolver: zodResolver(PasswordResetRequest),
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError("");
    try {
      await api("/auth/password-reset/request", {
        method: "POST",
        body: values,
      });
      setSent(true);
    } catch (error) {
      setFormError(applyApiError(error, setError, ["email"]));
    }
  });

  if (sent) {
    // Worded so it reveals nothing about whether the account exists.
    return (
      <Alert role="status">
        <AlertDescription>
          If an account uses that address, we have emailed it a link to reset
          the password. The link works once, within 30 minutes.
        </AlertDescription>
      </Alert>
    );
  }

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
      <FormActions>
        <Button type="submit" disabled={isSubmitting} className="max-sm:w-full">
          Email me a reset link
        </Button>
      </FormActions>
      <Link
        href="/sign-in"
        className={buttonVariants({ variant: "outline", className: "w-full" })}
      >
        Back to sign in
      </Link>
    </form>
  );
}
