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
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import {
  DISCLOSURE,
  DISCLOSURE_SUMMARY,
  FormActions,
} from "@/components/form-actions";
import { PageHeader } from "@/components/page-header";
import { Panel, PanelEmpty } from "@/components/panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
    <div className="grid gap-6">
      <PageHeader
        title="Invite codes"
        description={codesNeeded(codes.data?.required)}
      />
      {me.user.twoStep ? null : (
        <div className="flex gap-3 rounded-lg border border-l-4 border-l-warning bg-warning-soft px-4 py-3 text-sm">
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-warning"
          />
          <p>
            This account can make codes for anyone.{" "}
            <Link href="/settings/account" className="font-[650] underline">
              Turn on two-step verification
            </Link>{" "}
            so a stolen password is not enough.
          </p>
        </div>
      )}
      <Requests />
      <Panel title="New invite code">
        <div className="grid gap-4">
          {made === undefined ? null : (
            <MadeCode
              made={made}
              onDone={() => {
                setMade(undefined);
              }}
            />
          )}
          <NewCodeForm onMade={setMade} />
        </div>
      </Panel>
      <Panel title="Codes" flush>
        {codes.isPending ? (
          <p role="status" className="px-5 py-4">
            Loading the codes…
          </p>
        ) : null}
        {codes.isError ? (
          <p role="alert" className="px-5 py-4">
            Could not load the codes.
          </p>
        ) : null}
        {codes.data?.items.length === 0 ? (
          <PanelEmpty>No codes yet.</PanelEmpty>
        ) : null}
        {codes.data === undefined || codes.data.items.length === 0 ? null : (
          <CodesTable codes={codes.data.items} />
        )}
      </Panel>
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
      className="grid gap-4"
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
      <FormActions>
        <Button type="submit" disabled={isSubmitting}>
          Make a code
        </Button>
      </FormActions>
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
    <Table scrollLabel="Invite codes" className="min-w-[720px]">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Label</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Sign-ups</TableHead>
          <TableHead>Works until</TableHead>
          <TableHead>Used by</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {codes.map((code) => (
          <TableRow key={code.id} className="align-top">
            <th
              scope="row"
              className="px-4 py-3 text-left align-top text-[13px] font-[650] max-[560px]:px-3"
            >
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
            <TableCell className="align-top whitespace-normal">
              {STATUS_TEXT[code.status]}
            </TableCell>
            <TableCell className="align-top whitespace-normal">
              {code.maxUses === null
                ? `${String(code.uses.length)}, no limit`
                : `${String(code.uses.length)} of ${String(code.maxUses)}`}
            </TableCell>
            <TableCell className="align-top whitespace-normal">
              {code.expiresAt === null
                ? "No end"
                : formatInZone(code.expiresAt, zone)}
            </TableCell>
            <TableCell className="align-top whitespace-normal">
              {code.uses.length === 0 ? (
                <span className="text-muted-foreground">Nobody yet</span>
              ) : (
                <ul className="grid gap-1">
                  {code.uses.map((use) => (
                    <li key={`${use.email}-${use.usedAt}`}>
                      {use.name} ({use.email}), {formatInZone(use.usedAt, zone)}
                    </li>
                  ))}
                </ul>
              )}
            </TableCell>
            <TableCell className="text-right align-top">
              {code.status === "ACTIVE" ? <Withdraw code={code} /> : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
    <Panel
      title={`Requests${waiting.length === 0 ? "" : ` (${String(waiting.length)})`}`}
      flush
    >
      {requests.isError ? (
        <p role="alert" className="px-5 py-4">
          Could not load the requests.
        </p>
      ) : null}
      {requests.isSuccess && waiting.length === 0 ? (
        <PanelEmpty>No requests waiting.</PanelEmpty>
      ) : null}
      {waiting.length === 0 ? null : (
        <ul aria-label="Waiting requests" className="grid">
          {waiting.map((request) => (
            <WaitingRequest key={request.id} request={request} />
          ))}
        </ul>
      )}
      {answered.length === 0 ? null : (
        <div className="border-t px-5 py-4 max-[560px]:px-4">
          <details className={DISCLOSURE}>
            <summary className={DISCLOSURE_SUMMARY}>Answered requests</summary>
            <ul className="grid gap-1">
              {answered.map((request) => (
                <li key={request.id}>
                  {request.name} ({request.email}):{" "}
                  {request.status === "APPROVED" ? "approved" : "declined"}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </Panel>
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
    <li className="grid gap-2 border-b px-5 py-4 last:border-0 max-[560px]:px-4">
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

/** Whether this deployment needs a code to make a workspace, once known. */
function codesNeeded(required: boolean | undefined): string | undefined {
  if (required === undefined) return undefined;
  return required
    ? "Creating a workspace on this deployment needs an invite code. The demo needs none."
    : "Anyone can create a workspace on this deployment: codes are not needed now.";
}
