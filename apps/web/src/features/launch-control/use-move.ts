"use client";

import { Blocker, EventDetail, type EventStatus } from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import type { LaunchControl } from "./use-launch-control";

export interface Refusal {
  readonly message: string;
  readonly blockers: Blocker[];
}

function refusalFrom(error: unknown): Refusal {
  const blockers =
    error instanceof ApiError
      ? (z.array(Blocker).safeParse(error.problem.blockers).data ?? [])
      : [];
  return { message: errorMessage(error), blockers };
}

/**
 * Moving the event through its lifecycle, from the header or the current
 * task card: one mutation, so a refusal shows once wherever it was asked.
 */
export function useMove(control: LaunchControl, eventId: string) {
  const [refusal, setRefusal] = useState<Refusal | undefined>();
  const mutation = useMutation({
    mutationFn: (to: EventStatus) =>
      api(`/events/${eventId}/transitions`, {
        method: "POST",
        body: { to },
        schema: EventDetail,
        workspaceId: control.workspaceId,
      }),
    onMutate: () => {
      setRefusal(undefined);
    },
    onSuccess: (updated) => {
      toast.success(`The event is now ${updated.status.toLowerCase()}.`);
    },
    onError: (error) => {
      setRefusal(refusalFrom(error));
    },
    onSettled: () => control.refresh(),
  });
  return {
    to: (status: EventStatus) => {
      mutation.mutate(status);
    },
    isPending: mutation.isPending,
    refusal,
  };
}

export type Move = ReturnType<typeof useMove>;
