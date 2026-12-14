"use client";

import type { EventStatus } from "@goliveboard/contracts";
import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { type SubmitEvent, useId, useState } from "react";

import { FormAlert } from "@/components/form-alert";
import { FormField } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";

import { dayRange, type EventListFilters } from "./event-list-filters";
import { STATUS_LABELS, STATUSES } from "./event-status";

/**
 * Search applies on submit, so typing does not send a request per key. On
 * a phone the fields wait behind one button, so the events come first (the
 * first-use report, December 2026: four fields pushed them below the fold).
 */
export function EventFilters({
  onChange,
}: Readonly<{ onChange: (filters: EventListFilters) => void }>) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<EventStatus | "">("");
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [error, setError] = useState("");
  const [shown, setShown] = useState(false);
  const formId = useId();

  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (fromDay !== "" && toDay !== "" && toDay < fromDay) {
      setError("The last day must not be before the first.");
      return;
    }
    const search = q.trim();
    onChange({
      ...(search === "" ? {} : { q: search }),
      ...(status === "" ? {} : { status }),
      ...dayRange(fromDay, toDay),
    });
  }

  function clear() {
    setQ("");
    setStatus("");
    setFromDay("");
    setToDay("");
    setError("");
    onChange({});
  }

  return (
    <div className="grid gap-3 border-b px-5 py-4">
      <Button
        type="button"
        variant="outline"
        className="justify-self-start sm:hidden"
        aria-expanded={shown}
        aria-controls={formId}
        onClick={() => {
          setShown(!shown);
        }}
      >
        Search and filter
        <ChevronDown
          aria-hidden="true"
          className={cn("transition-transform", shown && "rotate-180")}
        />
      </Button>
      <form
        id={formId}
        role="search"
        onSubmit={apply}
        className={cn(
          "grid gap-x-3 gap-y-4 min-[640px]:grid-cols-2 min-[640px]:items-end min-[1151px]:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_auto]",
          !shown && "max-sm:hidden",
        )}
      >
        <div className="empty:hidden min-[640px]:col-span-full">
          <FormAlert message={error} />
        </div>
        <FormField
          label="Search titles"
          placeholder="Search by title"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
          }}
        />
        <NativeSelect
          label="Status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as EventStatus | "");
          }}
        >
          <option value="">All statuses</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {STATUS_LABELS[value]}
            </option>
          ))}
        </NativeSelect>
        <FormField
          label="Starting from"
          type="date"
          value={fromDay}
          onChange={(event) => {
            setFromDay(event.target.value);
          }}
        />
        <FormField
          label="Until"
          type="date"
          value={toDay}
          onChange={(event) => {
            setToDay(event.target.value);
          }}
        />
        <div className="flex gap-2 min-[640px]:col-span-full min-[1151px]:col-span-1">
          <Button type="submit" variant="outline">
            Search
          </Button>
          <Button type="button" variant="ghost" onClick={clear}>
            Clear
          </Button>
        </div>
      </form>
    </div>
  );
}
