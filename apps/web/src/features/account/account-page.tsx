"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChangePasswordRequest,
  PASSWORD_MIN_LENGTH,
  TwoStepEnabled,
  TwoStepRequest,
  TwoStepSetup,
} from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { PasswordField } from "@/components/password-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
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
      {me.activeWorkspace.isDemo ? null : (
        <section aria-labelledby="two-step-heading" className="grid gap-4">
          <h2 id="two-step-heading" className="text-lg font-semibold">
            Two-step verification
          </h2>
          <TwoStep on={me.user.twoStep} />
        </section>
      )}
    </div>
  );
}

/**
 * FR-AUTH-7: after the password, a code from an authenticator app (or one
 * of ten recovery codes) at each sign-in. Turned on by scanning a QR code
 * and typing the app's code; off with the password and a code.
 */
function TwoStep({ on }: Readonly<{ on: boolean }>) {
  const [setup, setSetup] = useState<TwoStepSetup>();
  const [recoveryCodes, setRecoveryCodes] = useState<readonly string[]>();
  const [now, setNow] = useState(on);
  const [error, setFormError] = useState("");
  const start = useMutation({
    mutationFn: () =>
      api("/me/two-step/setup", { method: "POST", schema: TwoStepSetup }),
    onSuccess: setSetup,
    onError: (failure) => {
      setFormError(errorMessage(failure));
    },
  });
  if (recoveryCodes !== undefined) {
    return (
      <RecoveryCodes
        codes={recoveryCodes}
        onDone={() => {
          setRecoveryCodes(undefined);
        }}
      />
    );
  }
  if (now) {
    return (
      <div className="grid gap-3">
        <p>
          <strong className="font-medium">On.</strong> Each sign-in asks for the
          code from your authenticator app after your password.
        </p>
        <CodeForm
          send={async (body) => {
            await api("/me/two-step/disable", { method: "POST", body });
            return [];
          }}
          submitLabel="Turn off two-step verification"
          variant="outline"
          onDone={() => {
            setNow(false);
            toast.success("Two-step verification is off");
          }}
        />
      </div>
    );
  }
  if (setup === undefined) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          Off. With it on, signing in also needs a code from an authenticator
          app on your phone (Google Authenticator, Microsoft Authenticator,
          1Password and others), so a stolen password is not enough.
        </p>
        <FormAlert message={error} />
        <Button
          className="justify-self-start"
          disabled={start.isPending}
          onClick={() => {
            setFormError("");
            start.mutate();
          }}
        >
          Set up two-step verification
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <ol className="grid list-decimal gap-3 pl-5 text-sm">
        <li>
          Scan this QR code with your authenticator app.
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made for this setup: nothing for Next's optimiser to fetch or cache */}
          <img
            src={setup.qrCode}
            alt="QR code for your authenticator app"
            width={200}
            height={200}
            className="mt-2 rounded-md border bg-white p-2"
          />
          <span className="mt-2 block text-muted-foreground">
            Cannot scan it? Enter this key in the app instead:{" "}
            <code className="font-mono select-all">{setup.secret}</code>
          </span>
        </li>
        <li>Type the six-digit code the app shows, and your password.</li>
      </ol>
      <CodeForm
        send={async (body) =>
          (
            await api("/me/two-step/confirm", {
              method: "POST",
              body,
              schema: TwoStepEnabled,
            })
          ).recoveryCodes
        }
        submitLabel="Turn on two-step verification"
        onDone={(codes) => {
          setSetup(undefined);
          setNow(true);
          setRecoveryCodes(codes);
        }}
      />
    </div>
  );
}

/** The password and a code, for turning it on or off. */
function CodeForm({
  send,
  submitLabel,
  variant = "default",
  onDone,
}: Readonly<{
  /** Sends the password and code; gives back any recovery codes. */
  send: (body: TwoStepRequest) => Promise<readonly string[]>;
  submitLabel: string;
  variant?: "default" | "outline";
  onDone: (recoveryCodes: readonly string[]) => void;
}>) {
  const router = useRouter();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TwoStepRequest>({
    resolver: zodResolver(TwoStepRequest),
    defaultValues: { password: "", code: "" },
  });
  const onSubmit = handleSubmit(async (body) => {
    setFormError("");
    try {
      onDone(await send(body));
      // The signed-in user, from the server, says whether it is on.
      router.refresh();
    } catch (error) {
      setFormError(applyApiError(error, setError, ["password", "code"]));
    }
  });
  return (
    <form
      method="post"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="grid max-w-sm gap-4"
    >
      <FormAlert message={formError} />
      <FormField
        label="Code from your authenticator app"
        autoComplete="one-time-code"
        inputMode="numeric"
        error={errors.code?.message}
        {...register("code")}
      />
      <PasswordField
        label="Your password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <Button
        type="submit"
        variant={variant}
        className="justify-self-start"
        disabled={isSubmitting}
      >
        {submitLabel}
      </Button>
    </form>
  );
}

/** The ten recovery codes, this once. */
function RecoveryCodes({
  codes,
  onDone,
}: Readonly<{ codes: readonly string[]; onDone: () => void }>) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      toast.success("Recovery codes copied");
    } catch {
      toast.error("Select and copy the codes.");
    }
  }
  return (
    <Alert role="status">
      <AlertTitle>Two-step verification is on</AlertTitle>
      <AlertDescription className="grid gap-3">
        <p>
          Keep these recovery codes somewhere safe, apart from your phone. Each
          signs you in once if you lose the app. They are shown only now.
        </p>
        <ul
          aria-label="Recovery codes"
          className="grid grid-cols-2 gap-1 font-mono select-all"
        >
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              void copy();
            }}
          >
            Copy the codes
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            I have kept them
          </Button>
        </div>
      </AlertDescription>
    </Alert>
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
      <PasswordField
        label="Current password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register("currentPassword")}
      />
      <PasswordField
        label="New password"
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
