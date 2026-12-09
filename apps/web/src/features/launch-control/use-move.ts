"use client";

import { Blocker, EventDetail, type EventStatus } from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { api, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { goTo } from "@/lib/navigation";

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
 * The page an event's new status is run from: a live event from its
 * operations room, an ended one at its report (the owner's walkthrough,
 * December 2026: going live left them in Launch Control, with one more
 * link to follow). Undefined where the page stays.
 */
export function pageAfterMove(eventId: string, status: EventStatus) {
  if (status === "LIVE") {
    return `/events/${eventId}/live`;
  }
  if (status === "COMPLETED") {
    return `/events/${eventId}/report`;
  }
  return undefined;
}

/**
 * Moving the event through its lifecycle, from the header or the current
 * task card: one mutation, so a refusal shows once wherever it was asked.
 * Going live opens the operations room, and completing opens the report.
 */
export function useMove(control: LaunchControl, eventId: string) {
  const router = useRouter();
  const pathname = usePathname();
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
      const next = pageAfterMove(eventId, updated.status);
      if (next !== undefined && next !== pathname) {
        goTo(router, next);
      }
    },
    onError: (error) => {
      setRefusal(refusalFrom(error));
    },
    onSettled: () => control.refresh(),
  });
  // The same function from render to render, so effects can depend on it.
  const { mutate } = mutation;
  const to = useCallback(
    (status: EventStatus) => {
      mutate(status);
    },
    [mutate],
  );
  return {
    to,
    isPending: mutation.isPending,
    refusal,
  };
}

export type Move = ReturnType<typeof useMove>;
