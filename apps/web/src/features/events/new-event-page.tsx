"use client";

import { EventDetail } from "@goliveboard/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { api } from "@/lib/api";

import { useMe } from "../shell/me-context";
import { EventForm } from "./event-form";
import { toEventFields } from "./event-form-values";
import { eventKeys } from "./event-keys";

/** Tomorrow at the given hour, as a datetime-local value. */
function tomorrowAt(hour: number): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(hour, 0, 0, 0);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:00`;
}

export function NewEventPage() {
  const { workspaceId } = useMe().activeWorkspace;
  const router = useRouter();
  const queryClient = useQueryClient();
  // One key for this form: if the response is lost and the user submits
  // again, the API returns the event it already created (NFR-5).
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const create = useMutation({
    mutationFn: (body: object) =>
      api("/events", {
        method: "POST",
        body,
        schema: EventDetail,
        workspaceId,
        idempotencyKey,
      }),
  });

  return (
    <div className="mx-auto grid w-full max-w-[916px] gap-5">
      <div className="grid gap-2">
        <Link
          href="/events"
          className="justify-self-start text-xs text-primary underline-offset-4 hover:underline"
        >
          <span aria-hidden="true">← </span>All events
        </Link>
        <h1 className="type-h1">New event</h1>
        <p className="text-muted-foreground">
          Set the schedule and public event information. Your event starts as a
          draft.
        </p>
      </div>
      <div className="grid items-start gap-4 min-[1001px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="rounded-lg border bg-card p-[22px] max-[560px]:p-4">
          <EventForm
            submitLabel="Create event"
            cancelHref="/events"
            defaultValues={{
              title: "",
              description: "",
              startsLocal: tomorrowAt(18),
              startsOccurrence: "",
              endsLocal: tomorrowAt(19),
              endsOccurrence: "",
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              expectedAttendance: "",
              ownerUserId: "",
            }}
            onSubmit={async (values) => {
              const event = await create.mutateAsync(toEventFields(values));
              await queryClient.invalidateQueries({
                queryKey: eventKeys.all(workspaceId),
              });
              router.push(`/events/${event.id}`);
            }}
          />
        </div>
        <div className="grid gap-4">
          <section
            aria-labelledby="what-next"
            className="grid gap-2.5 rounded-lg border bg-card p-[22px] max-[560px]:p-4"
          >
            <p className="eyebrow text-muted-foreground">What happens next</p>
            <h2 id="what-next" className="type-h2">
              Prepare for launch
            </h2>
            <p className="text-muted-foreground">
              In Launch Control: set who can register, check the stream, add a
              holding slate and work through the checklist.
            </p>
            <p className="text-xs text-muted-foreground">
              The scheduled time does not start the event: someone in the team
              takes it live.
            </p>
          </section>
          <Alert role="note">
            <Info aria-hidden="true" />
            <AlertTitle>Time zone matters</AlertTitle>
            <AlertDescription>
              A local time the clocks skip, or one that happens twice, must be
              settled before saving.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    </div>
  );
}
