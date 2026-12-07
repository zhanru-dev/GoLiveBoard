"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChangePasswordRequest,
  PASSWORD_MIN_LENGTH,
} from "@goliveboard/contracts";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";

import { useMe } from "../shell/me-context";

/** The signed-in person's own account: who they are, and their password. */
export function AccountPage() {
  const me = useMe();
  return (
    <div className="grid max-w-xl gap-10">
      <section aria-labelledby="account-heading" className="grid gap-2">
        <h1
          id="account-heading"
          className="text-2xl font-semibold tracking-tight"
        >
          Account
        </h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Name</dt>
          <dd>{me.user.name}</dd>
          <dt className="text-muted-foreground">Email</dt>
          <dd>{me.user.email}</dd>
        </dl>
      </section>
      <section aria-labelledby="password-heading" className="grid gap-4">
        <h2 id="password-heading" className="text-lg font-semibold">
          Change password
        </h2>
        {me.activeWorkspace.isDemo ? (
          <p className="text-sm text-muted-foreground">
            Everyone shares the demo&apos;s accounts, so their passwords cannot
            be changed.
          </p>
        ) : (
          <ChangePasswordForm />
        )}
      </section>
    </div>
  );
}

/**
 * FR-AUTH-6: the current password and a new one. This session stays
 * signed in; every other one is signed out.
 */
function ChangePasswordForm() {
  const [changed, setChanged] = useState(false);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordRequest>({
    resolver: zodResolver(ChangePasswordRequest),
    defaultValues: { currentPassword: "", newPassword: "" },
  });

  const onSubmit = handleSubmit(async (body) => {
    setFormError("");
    setChanged(false);
    try {
      await api("/me/password", { method: "PUT", body });
      reset();
      setChanged(true);
    } catch (error) {
      setFormError(
        applyApiError(error, setError, ["currentPassword", "newPassword"]),
      );
    }
  });

  return (
    <form
      method="post"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="grid gap-4"
    >
      {changed ? (
        <Alert role="status">
          <AlertDescription>
            Your password has been changed. Your other devices have been signed
            out.
          </AlertDescription>
        </Alert>
      ) : null}
      <FormAlert message={formError} />
      <FormField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register("currentPassword")}
      />
      <FormField
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${String(PASSWORD_MIN_LENGTH)} characters. Your other devices will be signed out.`}
        error={errors.newPassword?.message}
        {...register("newPassword")}
      />
      <Button
        type="submit"
        className="justify-self-start"
        disabled={isSubmitting}
      >
        Change password
      </Button>
    </form>
  );
}
