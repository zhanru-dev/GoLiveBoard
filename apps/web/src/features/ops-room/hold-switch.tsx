"use client";

import { HoldState } from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import type { LaunchControl } from "../launch-control/use-launch-control";

/**
 * FR-RN-9: take the picture off attendees' screens in an emergency, and
 * put it back (from Mudu's "close the picture on the watch page", the
 * owner's walkthrough, December 2026). Putting the slate up is confirmed;
 * showing the stream again is one click. The room's stream brings the
 * new state within a second; until then the switch shows what was asked.
 */
export function HoldSwitch({
  control,
  eventId,
  onHold,
}: Readonly<{ control: LaunchControl; eventId: string; onHold: boolean }>) {
  // What was asked, while the room still shows the state it was asked from.
  const [asked, setAsked] = useState<{ from: boolean; to: boolean }>();
  const shown = asked?.from === onHold ? asked.to : onHold;
  const change = useMutation({
    mutationFn: (to: boolean) =>
      api(`/events/${eventId}/hold`, {
        method: "PUT",
        body: { onHold: to },
        schema: HoldState,
        workspaceId: control.workspaceId,
      }),
    onMutate: (to) => {
      setAsked({ from: onHold, to });
    },
    onError: (error: Error) => {
      setAsked(undefined);
      toast.error(errorMessage(error));
    },
  });

  if (shown) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-3 rounded-lg bg-warning-soft px-3 py-2 text-warning"
      >
        <p className="text-sm font-medium">
          Attendees see the holding slate, not the stream.
        </p>
        {control.canEdit ? (
          <Button
            size="sm"
            className="ml-auto"
            disabled={change.isPending}
            onClick={() => {
              change.mutate(false);
            }}
          >
            Show the stream again
          </Button>
        ) : null}
      </div>
    );
  }
  if (!control.canEdit) {
    return null;
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={change.isPending}
        >
          Show the holding slate
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Show the holding slate?</AlertDialogTitle>
          <AlertDialogDescription>
            Attendees see the holding slate instead of the stream at once, until
            you show the stream again. Your encoder keeps sending the stream to
            your provider.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep the stream</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              change.mutate(true);
            }}
          >
            Show the holding slate
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
