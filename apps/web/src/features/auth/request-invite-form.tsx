"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { InviteRequestInput } from "@goliveboard/contracts";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { FormActions } from "@/components/form-actions";
import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { FormTextarea } from "@/components/form-textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";

type Values = z.input<typeof InviteRequestInput>;

/**
 * FR-ADM-2: anyone may ask for an invite code; the platform admin answers
 * by email. The answer here is the same whatever happened.
 */
export function RequestInviteForm() {
  const [sentTo, setSentTo] = useState<string>();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(InviteRequestInput),
    defaultValues: { name: "", email: "", reason: "", website: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError("");
    try {
      await api("/auth/invite-requests", { method: "POST", body: values });
      setSentTo(values.email);
    } catch (error) {
      setFormError(applyApiError(error, setError, ["name", "email", "reason"]));
    }
  });

  if (sentTo !== undefined) {
    return (
      <Alert role="status">
        <AlertDescription>
          Thank you. If your request is approved, a code will come to{" "}
          <strong>{sentTo}</strong> by email.{" "}
          <Link href="/" className="underline underline-offset-4">
            Back to the start
          </Link>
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
      <p className="text-sm text-muted-foreground">
        Creating a workspace here is by invitation. Tell us who you are, and the
        code comes by email once your request is approved. In the meantime, the
        demo needs no code.
      </p>
      <FormAlert message={formError} />
      <FormField
        label="Your name"
        autoComplete="name"
        error={errors.name?.message}
        {...register("name")}
      />
      <FormField
        label="Email address"
        type="email"
        autoComplete="email"
        hint="The code will only work with this address."
        error={errors.email?.message}
        {...register("email")}
      />
      <FormTextarea
        label="What will you use GoLiveBoard for? (optional)"
        error={errors.reason?.message}
        {...register("reason")}
      />
      {/* For robots only: people never see it, so a filled one is ignored. */}
      <div
        aria-hidden="true"
        className="absolute -left-[10000px] h-px w-px overflow-hidden"
      >
        <label>
          Website
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            {...register("website")}
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Your name and address are used only to answer this request. They are
        deleted 30 days after the answer, or after 90 days if there is none.
      </p>
      <FormActions>
        <Button type="submit" disabled={isSubmitting} className="max-sm:w-full">
          Ask for a code
        </Button>
      </FormActions>
    </form>
  );
}
