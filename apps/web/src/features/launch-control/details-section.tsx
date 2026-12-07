"use client";

import { EventDetail, type EventStatus, Member } from "@goliveboard/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api";

import { EventForm } from "../events/event-form";
import {
  changedEventFields,
  type EventFormValues,
  timeFieldsFor,
} from "../events/event-form-values";
import { teamKeys } from "../team/roles";
import { Section } from "./section";
import type { LaunchControl } from "./use-launch-control";

/** The id of the details form's start and end fields: the header's link. */
export const EVENT_TIMES_ID = "event-times";

/** Whose time can still change for attendees: before it goes live. */
export function timeChangeable(status: EventStatus): boolean {
  return status === "DRAFT" || status === "CONFIGURING" || status === "READY";
}

/**
 * FR-EV-5: whether saving these changes asks first about telling attendees.
 * Only when the time moves, for an event people have registered for that
 * is still going to happen.
 */
export function asksAboutAttendees(
  event: Pick<EventDetail, "status" | "confirmedAttendees">,
  changes: Readonly<Record<string, unknown>>,
): boolean {
  return (
    ("startsAt" in changes || "endsAt" in changes) &&
    (event.status === "CONFIGURING" || event.status === "READY") &&
    event.confirmedAttendees > 0
  );
}

/** What the toast says once the details are saved. */
export function savedMessage(
  body: Readonly<Record<string, unknown>>,
  confirmedAttendees: number,
): string {
  return body.notifyAttendees === true
    ? `Event details saved. ${people(confirmedAttendees)} will get an email with the new time.`
    : "Event details saved";
}

/** "1 person", "12 people". */
export function people(count: number): string {
  return count === 1 ? "1 person" : `${String(count)} people`;
}

type Answer = { readonly notify: boolean } | undefined;

/** FR-EV-1: editing the event, based on the version that was loaded. */
export function DetailsSection({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  const { workspaceId } = control;
  const members = useQuery({
    queryKey: teamKeys.members(workspaceId),
    queryFn: ({ signal }) =>
      api("/workspace/members", {
        schema: z.array(Member),
        workspaceId,
        signal,
      }),
  });
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`/events/${event.id}`, {
        method: "PATCH",
        body,
        ifMatch: event.version,
        schema: EventDetail,
        workspaceId,
      }),
    onSuccess: (_, body) =>
      toast.success(savedMessage(body, event.confirmedAttendees)),
    // On a conflict too, so the form shows what is stored now.
    onSettled: () => control.refresh(),
  });
  // The question about attendees, while it waits for an answer.
  const [asking, setAsking] = useState<(answer: Answer) => void>();
  const [notify, setNotify] = useState(true);
  const notifyId = useId();
  const answer = (given: Answer) => {
    asking?.(given);
    setAsking(undefined);
  };

  const starts = timeFieldsFor(event.startsAt, event.timeZone);
  const ends = timeFieldsFor(event.endsAt, event.timeZone);
  const original: EventFormValues = {
    title: event.title,
    description: event.description,
    startsLocal: starts.local,
    startsOccurrence: starts.occurrence,
    endsLocal: ends.local,
    endsOccurrence: ends.occurrence,
    timeZone: event.timeZone,
    expectedAttendance:
      event.expectedAttendance === null ? "" : String(event.expectedAttendance),
    ownerUserId: event.owner?.userId ?? "",
  };

  return (
    <Section
      id="details"
      title="Details"
      description="The title, times, owner and description attendees see. An owner and a description add points to readiness."
    >
      <EventForm
        // Saving bumps the version, which resets the form to what is stored.
        key={event.version}
        submitLabel="Save details"
        disabled={!control.canEdit}
        timesId={EVENT_TIMES_ID}
        owners={
          members.data?.map((member) => ({
            userId: member.userId,
            name: member.name,
          })) ?? []
        }
        defaultValues={original}
        onSubmit={async (values) => {
          const changes = changedEventFields(values, original);
          if (Object.keys(changes).length === 0) {
            toast.info("Nothing has changed.");
            return;
          }
          if (!asksAboutAttendees(event, changes)) {
            await save.mutateAsync(changes);
            return;
          }
          // Asked before saving, so a refusal still lands in the form.
          setNotify(true);
          const given = await new Promise<Answer>((resolve) => {
            setAsking(() => resolve);
          });
          if (given !== undefined) {
            await save.mutateAsync({
              ...changes,
              notifyAttendees: given.notify,
            });
          }
        }}
      />
      <AlertDialog
        open={asking !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            answer(undefined);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change the time?</AlertDialogTitle>
            <AlertDialogDescription>
              {people(event.confirmedAttendees)}{" "}
              {event.confirmedAttendees === 1 ? "has" : "have"} registered for
              this event.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1 text-sm">
            <label htmlFor={notifyId} className="flex items-center gap-2">
              <input
                id={notifyId}
                type="checkbox"
                className="size-4"
                checked={notify}
                onChange={(change) => {
                  setNotify(change.target.checked);
                }}
              />
              Email them the new time
            </label>
            {notify ? null : (
              <p className="text-muted-foreground">
                They will not be told. The event page shows the new time.
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                answer({ notify });
              }}
            >
              Change the time
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
