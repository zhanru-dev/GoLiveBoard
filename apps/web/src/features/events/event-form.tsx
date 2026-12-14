"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { EventOwner } from "@goliveboard/contracts";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { FormTextarea } from "@/components/form-textarea";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { applyApiError } from "@/lib/form-errors";
import { timeZones } from "@/lib/time";

import {
  API_FIELD_TO_FORM,
  digitsOnly,
  EVENT_FORM_FIELDS,
  EventFormValues,
} from "./event-form-values";
import { OccurrenceChoiceField } from "./occurrence-choice";

interface EventFormProps {
  readonly defaultValues: EventFormValues;
  readonly submitLabel: string;
  readonly onSubmit: (values: EventFormValues) => Promise<void>;
  /** Shows the owner picker (editing); creating leaves the owner empty. */
  readonly owners?: readonly EventOwner[];
  readonly disabled?: boolean;
  /**
   * The id of the start and end fields' group, so a link can open the form
   * there: its first field takes the focus (All settings, `data-focus-first`).
   */
  readonly timesId?: string;
  /** Where Cancel leads; with it, the buttons sit at the form's foot. */
  readonly cancelHref?: string;
}

/** The event's details, used to create an event and to edit one. */
export function EventForm({
  defaultValues,
  submitLabel,
  onSubmit,
  owners,
  disabled = false,
  timesId,
  cancelHref,
}: EventFormProps) {
  const zones = useMemo(() => timeZones(), []);
  const [formError, setFormError] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(EventFormValues),
    defaultValues,
  });

  const [startsLocal, endsLocal, timeZone] = useWatch({
    control,
    name: ["startsLocal", "endsLocal", "timeZone"],
  });

  const submit = handleSubmit(async (values) => {
    setFormError("");
    try {
      await onSubmit(values);
    } catch (error) {
      setFormError(
        applyApiError(error, setError, EVENT_FORM_FIELDS, API_FIELD_TO_FORM),
      );
    }
  });

  const attendance = register("expectedAttendance");

  return (
    <form
      method="post"
      onSubmit={(event) => void submit(event)}
      noValidate
      className="grid gap-4"
    >
      <FormAlert message={formError} />
      <fieldset disabled={disabled} className="grid gap-4">
        <FormField
          label="Title"
          error={errors.title?.message}
          {...register("title")}
        />
        <FormTextarea
          label="Description"
          hint="Shown to attendees on the event page."
          error={errors.description?.message}
          {...register("description")}
        />
        <div
          id={timesId}
          data-focus-first={timesId === undefined ? undefined : ""}
          className="grid scroll-mt-4 gap-4 sm:grid-cols-2"
        >
          <FormField
            label="Starts"
            type="datetime-local"
            error={errors.startsLocal?.message}
            {...register("startsLocal")}
          />
          <FormField
            label="Ends"
            type="datetime-local"
            error={errors.endsLocal?.message}
            {...register("endsLocal")}
          />
          <OccurrenceChoiceField
            label="Starts"
            local={startsLocal}
            timeZone={timeZone}
            registration={register("startsOccurrence")}
          />
          <OccurrenceChoiceField
            label="Ends"
            local={endsLocal}
            timeZone={timeZone}
            registration={register("endsOccurrence")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <NativeSelect
            label="Time zone"
            error={errors.timeZone?.message}
            {...register("timeZone")}
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </NativeSelect>
          <FormField
            label="Expected attendance"
            inputMode="numeric"
            autoComplete="off"
            hint="Optional. Used to compare the real audience in the operations room and the report."
            error={errors.expectedAttendance?.message}
            {...attendance}
            onChange={(change) => {
              // Only digits get in: "1,500" or "1 500" pasted is 1500.
              change.target.value = digitsOnly(change.target.value);
              void attendance.onChange(change);
            }}
            onBlur={(blur) => {
              // Checked on leaving the field, not only on submit.
              void attendance
                .onBlur(blur)
                .then(() => trigger("expectedAttendance"));
            }}
          />
        </div>
        {owners === undefined ? null : (
          <NativeSelect
            label="Owner"
            error={errors.ownerUserId?.message}
            {...register("ownerUserId")}
          >
            <option value="">Nobody yet</option>
            {owners.map((owner) => (
              <option key={owner.userId} value={owner.userId}>
                {owner.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {cancelHref === undefined ? (
          <Button
            type="submit"
            disabled={isSubmitting}
            className="justify-self-start"
          >
            {submitLabel}
          </Button>
        ) : (
          <div className="mt-1 flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button asChild variant="outline">
              <Link href={cancelHref}>Cancel</Link>
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {submitLabel}
            </Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
