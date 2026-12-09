"use client";

import type { EventStatus, Readiness } from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import type { LaunchControl } from "./use-launch-control";
import type { Move } from "./use-move";

/**
 * Going live, checking the stream first when its last check is too old to
 * go live on (the first-use report, December 2026): a ready event days
 * ahead keeps waiting for its start when its check goes stale, so going
 * live early ("Go live early", the demo's "Go live now") asks for a check
 * and goes live once one has succeeded. When the check fails, the card
 * says so, and nothing goes live.
 *
 * @returns the move, with going live through the check
 */
export function useGoLiveNow(
  control: LaunchControl,
  eventId: string,
  readiness: Readiness | undefined,
  move: Move,
): Move {
  const [wanted, setWanted] = useState(false);
  const stale =
    readiness?.blockers.some(
      ({ criterion }) => criterion === "STREAM_REACHABLE",
    ) ?? false;
  const check = useMutation({
    mutationFn: () =>
      api(`/events/${eventId}/stream/checks`, {
        method: "POST",
        workspaceId: control.workspaceId,
      }),
    onError: (error) => {
      setWanted(false);
      toast.error(errorMessage(error));
    },
    onSettled: () => control.refresh(),
  });
  const task = readiness?.task;
  // Decided while rendering, from the latest readiness (as useHeldTask
  // does): going live is a side effect, and happens below.
  const [goes, setGoes] = useState(0);
  if (wanted && task !== undefined && !check.isPending) {
    if (task.kind !== "WAIT_FOR_START" && task.kind !== "GO_LIVE") {
      // The check failed, or the event moved on: the card says what now.
      setWanted(false);
    } else if (task.waiting === null && !stale) {
      setWanted(false);
      setGoes((count) => count + 1);
    }
  }
  const { to } = move;
  useEffect(() => {
    if (goes > 0) {
      to("LIVE");
    }
  }, [goes, to]);
  return {
    ...move,
    to: (status: EventStatus) => {
      if (status !== "LIVE") {
        move.to(status);
        return;
      }
      setWanted(true);
      if (stale) {
        check.mutate();
      }
    },
    isPending: move.isPending || wanted || check.isPending,
  };
}
