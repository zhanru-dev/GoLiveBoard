"use client";

import {
  Asset,
  AssetUpload,
  HOLDING_SLATE_MAX_BYTES,
  HoldingSlate,
  ImageContentType,
} from "@goliveboard/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { Upload } from "lucide-react";
import { type ChangeEvent, useId, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import { eventKeys } from "../events/event-keys";
import { Section } from "./section";
import type { LaunchControl } from "./use-launch-control";

type Attempt =
  | { stage: "prepare"; file: File }
  | { stage: "send" | "confirm"; file: File; target: AssetUpload };

const PROGRESS = {
  prepare: "Preparing the upload",
  send: "Uploading the image",
  confirm: "Checking the uploaded image",
};

class StorageResponseError extends Error {
  constructor(readonly status: number) {
    super("Storage refused the upload");
  }
}

/** Resume at the last unfinished step so a verification retry does not upload twice. */
async function uploadSlate(
  control: LaunchControl,
  eventId: string,
  attempt: Attempt,
  remember: (next: Attempt) => void,
): Promise<Asset> {
  const { file } = attempt;
  let target: AssetUpload;
  if (
    attempt.stage === "prepare" ||
    (attempt.stage === "send" &&
      Date.parse(attempt.target.expiresAt) <= Date.now())
  ) {
    remember({ stage: "prepare", file });
    target = await api(`/events/${eventId}/assets/holding-slate`, {
      method: "POST",
      body: { contentType: file.type, sizeBytes: file.size },
      schema: AssetUpload,
      workspaceId: control.workspaceId,
    });
  } else {
    target = attempt.target;
  }
  if (attempt.stage !== "confirm") {
    remember({ stage: "send", file, target });
    const stored = await fetch(target.url, {
      method: target.method,
      headers: target.headers,
      body: file,
    });
    if (!stored.ok) throw new StorageResponseError(stored.status);
  }
  remember({ stage: "confirm", file, target });
  return api(`/assets/${target.assetId}/complete`, {
    method: "POST",
    schema: Asset,
    workspaceId: control.workspaceId,
  });
}

function uploadProblem(error: Error, attempt: Attempt) {
  let status: number | undefined;
  if (error instanceof StorageResponseError) status = error.status;
  if (error instanceof ApiError) status = error.problem.status;
  if (status === 413)
    return "This image is too large. Choose an image of 5 MB or smaller.";
  if (status === 415) return "Choose a JPEG, PNG or WebP image.";
  if (error instanceof ApiError && error.problem.code === "ASSET_REJECTED")
    return `${errorMessage(error)} Choose another image.`;
  if (error instanceof StorageResponseError && status === 403)
    return "Storage refused the upload link. Retry to get a fresh link.";
  if (status !== undefined && status >= 500)
    return `The service could not finish this step: ${PROGRESS[attempt.stage].toLowerCase()}. Please retry in a moment.`;
  if (error instanceof ApiError) return errorMessage(error);
  if (error instanceof StorageResponseError)
    return `Storage rejected the upload (HTTP ${String(status)}). Please try again.`;
  if (!(error instanceof TypeError))
    return "The event service returned an unexpected response. Please retry.";
  if (!navigator.onLine)
    return "You appear to be offline. Reconnect, then retry.";
  switch (attempt.stage) {
    case "prepare":
      return "Could not reach the event service to start the upload. Check your connection and retry.";
    case "send":
      return new URL(attempt.target.url).hostname.endsWith(".localhost")
        ? "Could not reach image storage. Check your connection and retry. In this local preview, also check that the browser trusts the storage certificate."
        : "Could not reach image storage. Check your connection and retry. If it keeps happening, contact your organiser.";
    case "confirm":
      return "The image was sent, but the event service could not confirm it. Retry to finish checking the image.";
  }
}

/** Problems the browser can spot before uploading anything. */
function checkFile(file: File): string | undefined {
  if (!ImageContentType.safeParse(file.type).success) {
    return "Choose a JPEG, PNG or WebP image.";
  }
  if (file.size === 0) return "This file is empty. Choose another image.";
  if (file.size > HOLDING_SLATE_MAX_BYTES) {
    return "The image must be 5 MB or smaller.";
  }
  return undefined;
}

export function HoldingSlateSection({
  control,
  eventId,
}: Readonly<{ control: LaunchControl; eventId: string }>) {
  return (
    <Section
      id="holding-slate"
      title="Holding slate"
      term="holdingSlate"
      description="Without one, the event cannot be marked ready."
    >
      <HoldingSlateEditor key={eventId} control={control} eventId={eventId} />
    </Section>
  );
}

/** The current slate and its upload, in the section or in the task card. */
export function HoldingSlateEditor({
  control,
  eventId,
}: Readonly<{ control: LaunchControl; eventId: string }>) {
  const inputId = useId();
  const [attempt, setAttempt] = useState<Attempt>();
  const [error, setError] = useState("");
  const slate = useQuery({
    queryKey: eventKeys.holdingSlate(control.workspaceId, eventId),
    queryFn: async ({ signal }) => {
      try {
        return await api(`/events/${eventId}/assets/holding-slate`, {
          schema: HoldingSlate,
          workspaceId: control.workspaceId,
          signal,
        });
      } catch (failure) {
        if (failure instanceof ApiError && failure.problem.status === 404) {
          return null;
        }
        throw failure;
      }
    },
  });
  const upload = useMutation({
    networkMode: "always",
    mutationFn: (next: Attempt) =>
      uploadSlate(control, eventId, next, setAttempt),
    onSuccess: () => {
      setAttempt(undefined);
      toast.success("Holding slate uploaded");
    },
    onSettled: () => control.refresh(),
  });

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) {
      return;
    }
    upload.reset();
    setAttempt(undefined);
    setError("");
    const problem = checkFile(file);
    if (problem !== undefined) {
      setError(`${file.name}: ${problem}`);
      return;
    }
    const next = { stage: "prepare", file } as const;
    setAttempt(next);
    upload.mutate(next);
  }

  const failure = upload.error;
  const canRetry =
    attempt !== undefined &&
    failure !== null &&
    !(
      failure instanceof ApiError &&
      failure.problem.status < 500 &&
      failure.problem.status !== 429 &&
      failure.problem.code !== "UPLOAD_NOT_FOUND"
    ) &&
    !(
      failure instanceof StorageResponseError &&
      [413, 415].includes(failure.status)
    );

  const pickerLabel = slate.data ? "Replace the image" : "Upload an image";

  function retry() {
    if (!attempt) return;
    let next = attempt;
    if (failure instanceof StorageResponseError && failure.status === 403)
      next = { stage: "prepare", file: attempt.file };
    if (
      failure instanceof ApiError &&
      failure.problem.code === "UPLOAD_NOT_FOUND" &&
      attempt.stage === "confirm"
    )
      next = { ...attempt, stage: "send" };
    setAttempt(next);
    upload.mutate(next);
  }

  return (
    <div className="grid min-w-0 gap-3">
      {control.canEdit ? (
        <>
          <FormAlert
            message={
              failure && attempt ? uploadProblem(failure, attempt) : error
            }
          />
          {attempt && (upload.isPending || failure) ? (
            <p role="status" className="break-all text-sm">
              {upload.isPending ? PROGRESS[attempt.stage] : "Selected file"}:{" "}
              {attempt.file.name}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {canRetry && (
              <Button
                type="button"
                className="min-h-11 max-sm:w-full"
                onClick={retry}
              >
                Retry upload
              </Button>
            )}
            <input
              id={inputId}
              type="file"
              accept={ImageContentType.options.join(",")}
              className="peer sr-only"
              aria-describedby={`${inputId}-help`}
              disabled={upload.isPending}
              onChange={choose}
            />
            <label
              htmlFor={inputId}
              className={cn(
                buttonVariants({
                  variant: canRetry ? "outline" : "default",
                  size: "lg",
                }),
                "min-h-11 cursor-pointer max-sm:w-full peer-focus-visible:ring-3 peer-focus-visible:ring-ring peer-disabled:cursor-wait peer-disabled:opacity-60",
              )}
            >
              <Upload aria-hidden="true" />
              {canRetry ? "Choose another image" : pickerLabel}
            </label>
          </div>
          <p id={`${inputId}-help`} className="text-sm text-muted-foreground">
            Choose the image attendees will see before the broadcast. JPEG, PNG
            or WebP · up to 5 MB.
          </p>
        </>
      ) : null}
      {slate.isSuccess && slate.data !== null ? (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived presigned URL that Next's image optimiser must not cache
        <img
          src={slate.data.downloadUrl}
          alt="Current holding slate"
          className="max-h-60 w-auto rounded-lg border"
        />
      ) : null}
      {!control.canEdit && slate.isSuccess && slate.data === null ? (
        <p>No holding slate yet.</p>
      ) : null}
    </div>
  );
}
