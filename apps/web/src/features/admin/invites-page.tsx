"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CreatedSignUpCode,
  InviteRequestList,
  InviteRequestView,
  SignUpCodeLabel,
  SignUpCodeList,
  type SignUpCodeStatus,
  SignUpCodeView,
} from "@goliveboard/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { applyApiError } from "@/lib/form-errors";
import { formatInZone } from "@/lib/time";

import { useMe } from "../shell/me-context";

const CODES_KEY = ["admin", "sign-up-codes"] as const;
const REQUESTS_KEY = ["admin", "invite-requests"] as const;

const STATUS_TEXT: Readonly<Record<SignUpCodeStatus, string>> = {
  ACTIVE: "Works",
  USED_UP: "Used up",
  EXPIRED: "Expired",
  WITHDRAWN: "Withdrawn",
};

/** The form's values: selects give strings; "" is no limit, no end. */
const NewCode = z.object({
  label: SignUpCodeLabel,
  maxUses: z.enum(["1", "5", "20", ""]),
  validDays: z.enum(["7", "30", "90", ""]),
});
type NewCode = z.infer<typeof NewCode>;

/**
 * FR-ADM-1: the platform admin's invite codes. Anyone else is told the
 * page does not exist, as the API says of its routes.
 */
export function InvitesPage() {
  const me = useMe();
  return me.platformAdmin ? (
    <Invites />
  ) : (
    <p role="alert">This page was not found.</p>
  );
}

function Invites() {
  const me = useMe();
  const codes = useQuery({
    queryKey: CODES_KEY,
    queryFn: ({ signal }) =>
      api("/admin/sign-up-codes", { schema: SignUpCodeList, signal }),
  });
  const [made, setMade] = useState<CreatedSignUpCode>();
  return (
    <div className="grid max-w-5xl gap-10">
      <section aria-labelledby="invites-heading" className="grid gap-2">
        <h1
          id="invites-heading"
          className="text-2xl font-semibold tracking-tight"
        >
          Invite codes
        </h1>
        {codes.data === undefined ? null : (
          <p className="text-muted-foreground">
            {codes.data.required
              ? "Creating a workspace on this deployment needs an invite code. The demo needs none."
              : "Anyone can create a workspace on this deployment: codes are not needed now."}
          </p>
        )}
        {me.user.twoStep ? null : (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
            This account can make codes for anyone.{" "}
            <Link href="/settings/account" className="font-medium underline">
              Turn on two-step verification
            </Link>{" "}
            so a stolen password is not enough.
          </p>
        )}
      </section>
      <Requests />
      <section aria-labelledby="new-code-heading" className="grid gap-4">
        <h2 id="new-code-heading" className="text-lg font-semibold">
          New invite code
        </h2>
        {made === undefined ? null : (
          <MadeCode
            made={made}
            onDone={() => {
              setMade(undefined);
            }}
          />
        )}
        <NewCodeForm onMade={setMade} />
      </section>
      <section aria-labelledby="codes-heading" className="grid gap-4">
        <h2 id="codes-heading" className="text-lg font-semibold">
          Codes
        </h2>
        {codes.isPending ? <p role="status">Loading the codes…</p> : null}
        {codes.isError ? <p role="alert">Could not load the codes.</p> : null}
        {codes.data?.items.length === 0 ? (
          <p className="text-muted-foreground">No codes yet.</p>
        ) : null}
        {codes.data === undefined || codes.data.items.length === 0 ? null : (
          <CodesTable codes={codes.data.items} />
        )}
      </section>
    </div>
  );
}

function NewCodeForm({
  onMade,
}: Readonly<{ onMade: (made: CreatedSignUpCode) => void }>) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewCode>({
    resolver: zodResolver(NewCode),
    defaultValues: { label: "", maxUses: "1", validDays: "30" },
  });
  const onSubmit = handleSubmit(async (values) => {
    setFormError("");
    try {
      const made = await api("/admin/sign-up-codes", {
        method: "POST",
        body: {
          label: values.label,
          maxUses: values.maxUses === "" ? null : Number(values.maxUses),
          validDays: values.validDays === "" ? null : Number(values.validDays),
        },
        schema: CreatedSignUpCode,
      });
      reset();
      onMade(made);
      await queryClient.invalidateQueries({ queryKey: CODES_KEY });
    } catch (error) {
      setFormError(applyApiError(error, setError, ["label"]));
    }
  });
  return (
    <form
      method="post"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="grid max-w-xl gap-4"
    >
      <FormAlert message={formError} />
      <FormField
        label="Who it is for"
        autoComplete="off"
        placeholder="acme-interview"
        hint="A short label: lower-case letters, digits and hyphens. It shows here, and in the log when the code is used."
        error={errors.label?.message}
        {...register("label")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <NativeSelect label="Sign-ups it allows" {...register("maxUses")}>
          <option value="1">1</option>
          <option value="5">5</option>
          <option value="20">20</option>
          <option value="">No limit</option>
        </NativeSelect>
        <NativeSelect label="Works for" {...register("validDays")}>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
          <option value="">No end</option>
        </NativeSelect>
      </div>
      <Button
        type="submit"
        className="justify-self-start"
        disabled={isSubmitting}
      >
        Make a code
      </Button>
    </form>
  );
}

/** The new code, this once: only its fingerprint is kept. */
function MadeCode({
  made,
  onDone,
}: Readonly<{ made: CreatedSignUpCode; onDone: () => void }>) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(made.code);
      toast.success("Code copied");
    } catch {
      toast.error("Select and copy the code.");
    }
  }
  return (
    <Alert role="status">
      <AlertTitle>Code for {made.signUpCode.label}</AlertTitle>
      <AlertDescription className="grid gap-3">
        <p className="font-mono text-lg tracking-wider select-all">
          {made.code}
        </p>
        <p>
          Copy it now and send it to them yourself: it is shown only once, and
          GoLiveBoard keeps only a fingerprint of it.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              void copy();
            }}
          >
            Copy code
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            Done
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

function CodesTable({ codes }: Readonly<{ codes: readonly SignUpCodeView[] }>) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              Label
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Status
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Sign-ups
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Works until
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Used by
            </th>
            <th scope="col" className="py-2 font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {codes.map((code) => (
            <tr key={code.id} className="border-t align-top">
              <th scope="row" className="py-2 pr-4 font-medium">
                {code.label}
                {code.imported ? (
                  <span className="block text-xs font-normal text-muted-foreground">
                    From the old parameter
                  </span>
                ) : null}
                {code.email === null ? null : (
                  <span className="block text-xs font-normal text-muted-foreground">
                    For {code.email} only
                  </span>
                )}
              </th>
              <td className="py-2 pr-4">{STATUS_TEXT[code.status]}</td>
              <td className="py-2 pr-4">
                {code.maxUses === null
                  ? `${String(code.uses.length)}, no limit`
                  : `${String(code.uses.length)} of ${String(code.maxUses)}`}
              </td>
              <td className="py-2 pr-4">
                {code.expiresAt === null
                  ? "No end"
                  : formatInZone(code.expiresAt, zone)}
              </td>
              <td className="py-2 pr-4">
                {code.uses.length === 0 ? (
                  <span className="text-muted-foreground">Nobody yet</span>
                ) : (
                  <ul className="grid gap-1">
                    {code.uses.map((use) => (
                      <li key={`${use.email}-${use.usedAt}`}>
                        {use.name} ({use.email}),{" "}
                        {formatInZone(use.usedAt, zone)}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
              <td className="py-2">
                {code.status === "ACTIVE" ? <Withdraw code={code} /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Withdraw({ code }: Readonly<{ code: SignUpCodeView }>) {
  const queryClient = useQueryClient();
  const withdraw = useMutation({
    mutationFn: () =>
      api(`/admin/sign-up-codes/${code.id}/withdraw`, {
        method: "POST",
        schema: SignUpCodeView,
      }),
    onSuccess: () =>
      toast.success(`The code for ${code.label} no longer works`),
    onError: (failure) => toast.error(errorMessage(failure)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CODES_KEY }),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={withdraw.isPending}
          aria-label={`Withdraw the code for ${code.label}`}
        >
          Withdraw
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Withdraw the code for {code.label}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            It stops working at once. Accounts already made with it stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              withdraw.mutate();
            }}
          >
            Withdraw
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * FR-ADM-2: requests from the sign-up page. Approving one emails a code
 * for that address; declining sends nothing.
 */
function Requests() {
  const requests = useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: ({ signal }) =>
      api("/admin/invite-requests", { schema: InviteRequestList, signal }),
  });
  const waiting =
    requests.data?.items.filter(({ status }) => status === "PENDING") ?? [];
  const answered =
    requests.data?.items.filter(({ status }) => status !== "PENDING") ?? [];
  return (
    <section aria-labelledby="requests-heading" className="grid gap-4">
      <h2 id="requests-heading" className="text-lg font-semibold">
        Requests{waiting.length === 0 ? "" : ` (${String(waiting.length)})`}
      </h2>
      {requests.isError ? (
        <p role="alert">Could not load the requests.</p>
      ) : null}
      {requests.isSuccess && waiting.length === 0 ? (
        <p className="text-muted-foreground">No requests waiting.</p>
      ) : null}
      {waiting.length === 0 ? null : (
        <ul aria-label="Waiting requests" className="grid gap-3">
          {waiting.map((request) => (
            <WaitingRequest key={request.id} request={request} />
          ))}
        </ul>
      )}
      {answered.length === 0 ? null : (
        <details className="text-sm">
          <summary className="w-fit cursor-pointer py-2 text-muted-foreground">
            Answered requests
          </summary>
          <ul className="grid gap-1">
            {answered.map((request) => (
              <li key={request.id}>
                {request.name} ({request.email}):{" "}
                {request.status === "APPROVED" ? "approved" : "declined"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function WaitingRequest({ request }: Readonly<{ request: InviteRequestView }>) {
  const queryClient = useQueryClient();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const answer = useMutation({
    mutationFn: (decision: "approve" | "decline") =>
      api(`/admin/invite-requests/${request.id}/${decision}`, {
        method: "POST",
        schema: InviteRequestView,
      }),
    onSuccess: (_, decision) =>
      toast.success(
        decision === "approve"
          ? `A code is on its way to ${request.email}`
          : `Request from ${request.name} declined`,
      ),
    onError: (failure) => toast.error(errorMessage(failure)),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: REQUESTS_KEY }),
        queryClient.invalidateQueries({ queryKey: CODES_KEY }),
      ]),
  });
  return (
    <li className="grid gap-2 rounded-lg border p-4">
      <p>
        <strong className="font-medium">{request.name}</strong> ({request.email}
        ),{" "}
        <span className="text-muted-foreground">
          {formatInZone(request.createdAt, zone)}
        </span>
      </p>
      {request.reason === "" ? null : (
        <p className="text-sm whitespace-pre-line">{request.reason}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={answer.isPending}
          aria-label={`Approve the request from ${request.name}`}
          onClick={() => {
            answer.mutate("approve");
          }}
        >
          Approve and email a code
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={answer.isPending}
          aria-label={`Decline the request from ${request.name}`}
          onClick={() => {
            answer.mutate("decline");
          }}
        >
          Decline
        </Button>
      </div>
    </li>
  );
}
