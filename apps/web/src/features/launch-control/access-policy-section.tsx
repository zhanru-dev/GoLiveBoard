"use client";

import { AccessPolicy, type AccessMode } from "@goliveboard/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { type SubmitEvent, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { FormTextarea } from "@/components/form-textarea";
import { NativeSelect } from "@/components/native-select";
import {
  DISCLOSURE,
  DISCLOSURE_SUMMARY,
  FormActions,
} from "@/components/form-actions";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import { eventKeys } from "../events/event-keys";
import { useReportDirty } from "./report-dirty";
import { Section } from "./section";
import type { LaunchControl } from "./use-launch-control";

const MODE_LABELS: Readonly<Record<AccessMode, string>> = {
  PUBLIC: "Anyone can register",
  EMAIL_DOMAIN: "Only these email domains",
  INVITE_ONLY: "Invitation only",
};

/**
 * The version a first policy starts with (independent review, December
 * 2026: asked for one up front, people did not know what to enter). It can
 * be changed, under the form, when the notice changes.
 */
export const DEFAULT_PRIVACY_NOTICE_VERSION = "1";

/** FR-AD-2: who may register. Missing policy is a hard blocker. */
export function AccessPolicySection({
  control,
  eventId,
}: Readonly<{ control: LaunchControl; eventId: string }>) {
  return (
    <Section
      id="access-policy"
      title="Access policy"
      term="accessPolicy"
      description="Who may register. Until it is set, nobody can, and the event cannot be marked ready."
    >
      <AccessPolicyEditor control={control} eventId={eventId} />
    </Section>
  );
}

/**
 * The policy and its form, in the section or in the current task card.
 * `onDirtyChange` hears whether the form holds unsaved changes.
 */
/** Who can attend the event: null until it is decided. */
export function useAccessPolicy(workspaceId: string, eventId: string) {
  return useQuery({
    queryKey: eventKeys.accessPolicy(workspaceId, eventId),
    queryFn: async ({ signal }) => {
      try {
        return await api(`/events/${eventId}/access-policy`, {
          schema: AccessPolicy,
          workspaceId,
          signal,
        });
      } catch (error) {
        // Not set yet: an expected state, not a failure.
        if (error instanceof ApiError && error.problem.status === 404) {
          return null;
        }
        throw error;
      }
    },
  });
}

export function AccessPolicyEditor({
  control,
  eventId,
  onDirtyChange,
}: Readonly<{
  control: LaunchControl;
  eventId: string;
  onDirtyChange?: (dirty: boolean) => void;
}>) {
  const { workspaceId } = control;
  const policy = useAccessPolicy(workspaceId, eventId);

  return (
    <>
      {policy.isPending ? (
        <p role="status">Loading the access policy…</p>
      ) : null}
      {policy.isError ? (
        <p role="alert">Could not load the access policy.</p>
      ) : null}
      {policy.isSuccess ? (
        <PolicyForm
          // A new version resets the form to what is stored.
          key={
            onDirtyChange === undefined ? (policy.data?.version ?? 0) : eventId
          }
          control={control}
          eventId={eventId}
          current={policy.data}
          onDirtyChange={onDirtyChange}
        />
      ) : null}
    </>
  );
}

function PolicyForm({
  control,
  eventId,
  current,
  onDirtyChange,
}: Readonly<{
  control: LaunchControl;
  eventId: string;
  current: AccessPolicy | null;
  onDirtyChange?: (dirty: boolean) => void;
}>) {
  const [mode, setMode] = useState<AccessMode>(current?.mode ?? "PUBLIC");
  const [domains, setDomains] = useState(
    current?.allowedDomains.join("\n") ?? "",
  );
  const [notice, setNotice] = useState(
    current?.privacyNoticeVersion ?? DEFAULT_PRIVACY_NOTICE_VERSION,
  );
  const [error, setError] = useState("");
  // What is stored: the policy loaded, or what was just saved (the form
  // is clean at once, before the policy is loaded again).
  const [saved, setSaved] = useState({
    mode: current?.mode ?? "PUBLIC",
    domains: current?.allowedDomains.join("\n") ?? "",
    notice: current?.privacyNoticeVersion ?? DEFAULT_PRIVACY_NOTICE_VERSION,
  });
  useReportDirty(
    mode !== saved.mode || domains !== saved.domains || notice !== saved.notice,
    onDirtyChange,
  );
  const save = useMutation({
    mutationFn: () =>
      api(`/events/${eventId}/access-policy`, {
        method: "PUT",
        body: {
          mode,
          allowedDomains:
            mode === "EMAIL_DOMAIN"
              ? domains.split(/[\s,]+/).filter((domain) => domain !== "")
              : [],
          privacyNoticeVersion: notice,
        },
        // The first save creates the policy and must not send a version.
        ...(current === null ? {} : { ifMatch: current.version }),
        schema: AccessPolicy,
        workspaceId: control.workspaceId,
      }),
    onSuccess: (policy) => {
      setSaved({ mode, domains, notice });
      toast.success(`Registration saved: ${MODE_LABELS[policy.mode]}.`);
    },
    onError: (failure) => {
      setError(
        failure instanceof ApiError && failure.problem.errors !== undefined
          ? failure.problem.errors
              .map((fieldError) => fieldError.message)
              .join(" ")
          : errorMessage(failure),
      );
    },
    onSettled: () => control.refresh(),
  });

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    save.mutate();
  }

  if (!control.canEdit) {
    return current === null ? (
      <p className="text-muted-foreground">No access policy has been set.</p>
    ) : (
      <p>
        {MODE_LABELS[current.mode]}
        {current.allowedDomains.length > 0
          ? `: ${current.allowedDomains.join(", ")}`
          : ""}
      </p>
    );
  }
  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-4">
      <FormAlert message={error} />
      {onDirtyChange === undefined ? (
        <NativeSelect
          label="Who can register"
          value={mode}
          onChange={(event) => {
            setMode(event.target.value as AccessMode);
          }}
        >
          {(Object.keys(MODE_LABELS) as AccessMode[]).map((value) => (
            <option key={value} value={value}>
              {MODE_LABELS[value]}
            </option>
          ))}
        </NativeSelect>
      ) : (
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">Who can register</legend>
          {(Object.keys(MODE_LABELS) as AccessMode[]).map((value) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-4 py-2 has-checked:border-primary has-checked:bg-accent"
            >
              <input
                type="radio"
                name="registration-mode"
                value={value}
                checked={mode === value}
                onChange={() => {
                  setMode(value);
                }}
              />
              {MODE_LABELS[value]}
            </label>
          ))}
        </fieldset>
      )}
      {mode === "EMAIL_DOMAIN" ? (
        <FormTextarea
          label="Allowed email domains"
          hint="One per line, for example example.com"
          value={domains}
          onChange={(event) => {
            setDomains(event.target.value);
          }}
        />
      ) : null}
      {/* A first policy needs only the choice; once set, the notice's
          version can be changed too, in a step opened from the list. */}
      {onDirtyChange === undefined || current !== null ? (
        <details className={DISCLOSURE}>
          <summary className={DISCLOSURE_SUMMARY}>
            Privacy notice version: {notice === "" ? "none" : notice}
          </summary>
          <div className="mt-3">
            <FormField
              label="Privacy notice version"
              hint="The version of your privacy notice that attendees agree to when they register. Change it when the notice changes."
              value={notice}
              onChange={(event) => {
                setNotice(event.target.value);
              }}
            />
          </div>
        </details>
      ) : null}
      <FormActions>
        <Button type="submit" disabled={save.isPending}>
          {onDirtyChange ? "Save registration rules" : "Save access policy"}
        </Button>
      </FormActions>
    </form>
  );
}
