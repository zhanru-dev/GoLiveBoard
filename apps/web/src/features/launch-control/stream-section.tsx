"use client";

import { EventDetail, Incident, StreamCheckPage } from "@goliveboard/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type SubmitEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import {
  DISCLOSURE,
  DISCLOSURE_SUMMARY,
  FormActions,
} from "@/components/form-actions";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatInZone } from "@/lib/time";

import { eventKeys } from "../events/event-keys";
import { useMe } from "../shell/me-context";
import { useReadiness } from "./readiness-panel";
import { useReportDirty } from "./report-dirty";
import {
  TEST_STREAM_IN_USE,
  useShowsTestStream,
  useTestStream,
} from "./test-stream";
import { Section } from "./section";
import { LIVE_REFRESH_MS, type LaunchControl } from "./use-launch-control";
import { SampleStreams } from "./sample-streams";

/** Shown in Launch Control; the full history is in the API. */
const RECENT_CHECKS = 5;

/** FR-ST-1 and FR-ST-2: the stream URL, its checks and incidents. */
export function StreamSection({
  control,
  event,
  demoStreamUrl,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string;
}>) {
  return (
    <Section
      id="stream"
      title="Stream"
      description="The HLS link from your streaming provider. GoLiveBoard checks it every 30 seconds; while it fails, the event cannot go live, and once live a failure opens an incident."
    >
      <StreamUrlEditor
        control={control}
        event={event}
        demoStreamUrl={demoStreamUrl}
      />
      <RecentChecks control={control} event={event} />
    </Section>
  );
}

/**
 * The stream URL's form, in the section or in the current task card.
 * `onDirtyChange` hears whether it holds an unsaved address.
 */
export function StreamUrlEditor({
  control,
  event,
  demoStreamUrl,
  onDirtyChange,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string;
  onDirtyChange?: (dirty: boolean) => void;
}>) {
  const { isDemo } = useMe().activeWorkspace;
  const testStream = useShowsTestStream(event);
  return (
    <>
      {testStream ? (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
          <strong className="font-medium">Test stream.</strong>{" "}
          {TEST_STREAM_IN_USE} Put your provider&apos;s link in before going
          live.
        </p>
      ) : null}
      {control.canEdit ? (
        <StreamUrlForm
          key={onDirtyChange === undefined ? event.streamUrl : event.id}
          control={control}
          event={event}
          demoStreamUrl={isDemo ? (demoStreamUrl ?? null) : undefined}
          onDirtyChange={onDirtyChange}
        />
      ) : (
        <p>{event.streamUrl ?? "No stream URL has been set."}</p>
      )}
    </>
  );
}

/**
 * In the demo (`demoStreamUrl` not undefined) nobody may enter an address:
 * stream checks would send requests wherever strangers point them. The
 * deployment's test stream, when it has one, is one button away instead.
 */
function StreamUrlForm({
  control,
  event,
  demoStreamUrl,
  onDirtyChange,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  demoStreamUrl?: string | null;
  onDirtyChange?: (dirty: boolean) => void;
}>) {
  const [url, setUrl] = useState(event.streamUrl ?? demoStreamUrl ?? "");
  const [backup, setBackup] = useState(event.backupStreamUrl ?? "");
  // What is stored: clean at once after a save, before the event reloads.
  const [saved, setSaved] = useState(event.streamUrl ?? demoStreamUrl ?? "");
  const [savedBackup, setSavedBackup] = useState(event.backupStreamUrl ?? "");
  useReportDirty(url !== saved || backup !== savedBackup, onDirtyChange);
  // A check already under way: asking again would only queue another.
  const waiting = useReadiness(control, event.id).data?.task.waiting;
  const checking = waiting !== undefined && waiting !== null && !waiting.stuck;
  const [error, setError] = useState("");
  const testStreamUrl = useTestStream();
  const save = useMutation({
    mutationFn: (links: { url: string; backupUrl?: string | null }) =>
      api(`/events/${event.id}/stream`, {
        method: "PUT",
        body: links,
        schema: EventDetail,
        workspaceId: control.workspaceId,
      }),
    onSuccess: (_, links) => {
      setSaved(links.url);
      if (links.backupUrl !== undefined) {
        setSavedBackup(links.backupUrl ?? "");
      }
      toast.success("Stream URL saved; checking it now");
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
  const check = useMutation({
    mutationFn: () =>
      api(`/events/${event.id}/stream/checks`, {
        method: "POST",
        workspaceId: control.workspaceId,
      }),
    onSuccess: () => toast.success("Checking the stream…"),
    onError: (failure) => toast.error(errorMessage(failure)),
    onSettled: () => control.refresh(),
  });

  function submit(formEvent: SubmitEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setError("");
    // The demo has no backup field: its links are left as they are.
    save.mutate(
      demoStreamUrl === undefined
        ? { url, backupUrl: backup.trim() === "" ? null : backup.trim() }
        : { url },
    );
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-3">
      <FormAlert message={error} />
      {demoStreamUrl === undefined ? (
        <FormField
          label="Video playback link"
          type="url"
          placeholder="https://stream.example.com/live/index.m3u8"
          hint="Paste the HLS playback link from your video provider."
          value={url}
          onChange={(changeEvent) => {
            setUrl(changeEvent.target.value);
          }}
        />
      ) : null}
      {demoStreamUrl === undefined ? (
        <FormField
          label="Backup playback link (optional)"
          type="url"
          placeholder="https://backup.example.com/live/index.m3u8"
          hint="A second stream of the same broadcast, if your provider runs one. GoLiveBoard checks it beside the main one. Leave it empty if you have none."
          value={backup}
          onChange={(changeEvent) => {
            setBackup(changeEvent.target.value);
          }}
        />
      ) : null}
      {demoStreamUrl === null ? (
        <p className="text-sm text-muted-foreground">
          Stream checks are switched off in the demo. Its administrator can
          configure a sample video.
        </p>
      ) : null}
      {demoStreamUrl === undefined ? (
        <StreamLinkHelp title={event.title} />
      ) : null}
      {demoStreamUrl === undefined ? (
        <SampleStreams
          onUseMain={(sample) => {
            setError("");
            setUrl(sample);
          }}
          onUseBackup={(sample) => {
            setError("");
            setBackup(sample);
          }}
        />
      ) : null}
      {demoStreamUrl === undefined &&
      testStreamUrl !== undefined &&
      event.streamUrl === null ? (
        <p className="text-sm">
          No link yet?{" "}
          <button
            type="button"
            className="min-h-11 font-medium text-primary underline decoration-primary/40 underline-offset-4"
            disabled={save.isPending}
            onClick={() => {
              setError("");
              setUrl(testStreamUrl);
              save.mutate({ url: testStreamUrl });
            }}
          >
            Try a test stream
          </button>
          : a sample video, to see the checks and the watch page work.
        </p>
      ) : null}
      <FormActions>
        {event.streamUrl === null ? null : (
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending || check.isPending || checking}
            onClick={() => {
              check.mutate();
            }}
          >
            {checking ? "Checking…" : "Check now"}
          </Button>
        )}
        {demoStreamUrl === null ? null : (
          <Button
            type="submit"
            disabled={save.isPending || check.isPending || checking}
          >
            {demoStreamUrl === undefined
              ? "Save and check link"
              : "Check the sample video"}
          </Button>
        )}
      </FormActions>
    </form>
  );
}

function StreamLinkHelp({ title }: Readonly<{ title: string }>) {
  const request = `Could you send me the HLS playback link for “${title}”? I need the viewer playback URL so I can check the video before we go live.`;
  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(request);
      toast.success("Request copied. Send it to your video producer.");
    } catch {
      toast.error("Select and copy the message above.");
    }
  }
  return (
    <details className={DISCLOSURE}>
      <summary className={DISCLOSURE_SUMMARY}>
        Where do I get this link?
      </summary>
      <p>
        Ask the person running your broadcast. Paste their reply in the field
        above.
      </p>
      <blockquote className="my-3 border-l-2 pl-3 select-text">
        {request}
      </blockquote>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          void copyRequest();
        }}
      >
        Copy request
      </Button>
    </details>
  );
}

/**
 * The last few checks, and an open incident: in the section, and with the
 * stream's step once it is opened from the list.
 */
export function RecentChecks({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  const { workspaceId } = control;
  const checks = useQuery({
    queryKey: eventKeys.streamChecks(workspaceId, event.id),
    queryFn: ({ signal }) =>
      api(`/events/${event.id}/stream/checks?limit=${String(RECENT_CHECKS)}`, {
        schema: StreamCheckPage,
        workspaceId,
        signal,
      }),
    // A requested check finishes a moment later in the worker.
    refetchInterval: LIVE_REFRESH_MS,
  });
  const incidents = useQuery({
    queryKey: eventKeys.incidents(workspaceId, event.id),
    queryFn: ({ signal }) =>
      api(`/events/${event.id}/incidents`, {
        schema: z.array(Incident),
        workspaceId,
        signal,
      }),
    refetchInterval: LIVE_REFRESH_MS,
  });
  // A new check can change readiness and open or resolve an incident: show
  // those at the same moment as the check itself.
  const queryClient = useQueryClient();
  const latestCheck = checks.data?.items[0]?.id;
  useEffect(() => {
    if (latestCheck === undefined) {
      return;
    }
    void queryClient.invalidateQueries({
      queryKey: eventKeys.readiness(workspaceId, event.id),
    });
    void queryClient.invalidateQueries({
      queryKey: eventKeys.incidents(workspaceId, event.id),
    });
  }, [latestCheck, queryClient, workspaceId, event.id]);
  const open =
    incidents.data?.filter((incident) => incident.resolvedAt === null) ?? [];

  return (
    <div className="grid gap-2">
      {open.length > 0 ? (
        <p role="alert" className="font-medium text-destructive">
          Stream down since{" "}
          {formatInZone(open[0]?.openedAt ?? "", event.timeZone)}
        </p>
      ) : null}
      <h3 className="type-h3">Recent checks</h3>
      {checks.isSuccess && checks.data.items.length === 0 ? (
        <p className="text-muted-foreground">Not checked yet.</p>
      ) : null}
      {checks.isError ? (
        <p role="alert">Could not load the stream checks.</p>
      ) : null}
      <ul className="grid gap-1 text-sm">
        {checks.data?.items.map((item) => (
          <li key={item.id}>
            {formatInZone(item.checkedAt, event.timeZone)}:{" "}
            {item.role === "BACKUP" ? "backup, " : ""}
            {item.ok
              ? `reachable (HTTP ${String(item.httpStatus)}, ${String(item.latencyMs)} ms)`
              : `failed: ${item.failure ?? "unknown"}`}
          </li>
        ))}
      </ul>
    </div>
  );
}
