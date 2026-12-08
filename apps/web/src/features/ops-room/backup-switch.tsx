"use client";

import { BackupState, type LiveOps } from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { timeInZone } from "@/lib/time";

import type { LaunchControl } from "../launch-control/use-launch-control";

/**
 * FR-ST-5: which stream attendees watch, while a live event has a backup.
 * GoLiveBoard moves them to the backup by itself when the main stream goes
 * down; the team can move them either way, each in one click, and moving
 * back is always the team's call (docs/design/backup-stream.md). The
 * room's stream brings the new state within a second; until then the
 * switch shows what was asked.
 */
export function BackupSwitch({
  control,
  room,
}: Readonly<{ control: LaunchControl; room: LiveOps }>) {
  const onBackup = room.event.onBackup;
  const [asked, setAsked] = useState<{ from: boolean; to: boolean }>();
  const shown = asked?.from === onBackup ? asked.to : onBackup;
  const change = useMutation({
    mutationFn: (to: boolean) =>
      api(`/events/${room.event.id}/backup`, {
        method: "PUT",
        body: { onBackup: to },
        schema: BackupState,
        workspaceId: control.workspaceId,
      }),
    onMutate: (to) => {
      setAsked({ from: onBackup, to });
    },
    onError: (error: Error) => {
      setAsked(undefined);
      toast.error(errorMessage(error));
    },
  });

  if (shown) {
    const moved = room.timeline.findLast(
      (moment) => moment.kind === "BACKUP_STARTED",
    );
    const mainDown = room.stream !== null && !room.stream.ok;
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-3 rounded-lg bg-warning-soft px-3 py-2 text-warning"
      >
        <p className="text-sm font-medium">
          Attendees are watching the backup stream
          {moved?.kind === "BACKUP_STARTED"
            ? `, ${moved.automatic ? "moved automatically when the main stream went down" : "moved by the team"} at ${timeInZone(moved.at, room.event.timeZone)}`
            : ""}
          .{mainDown ? " The main stream is still down." : ""}
        </p>
        {control.canEdit ? (
          <Button
            size="sm"
            variant={mainDown ? "outline" : "default"}
            className="ml-auto"
            disabled={change.isPending}
            onClick={() => {
              change.mutate(false);
            }}
          >
            Back to the main stream
          </Button>
        ) : null}
      </div>
    );
  }
  const backupDown = room.backupStream !== null && !room.backupStream.ok;
  return control.canEdit ? (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm text-muted-foreground">
        {backupDown
          ? "The backup stream is down too: attendees moved there would see nothing until it plays."
          : "If the main stream goes down, attendees move to the backup by themselves."}
      </p>
      <Button
        size="sm"
        variant="outline"
        className="ml-auto"
        disabled={change.isPending}
        onClick={() => {
          change.mutate(true);
        }}
      >
        Move attendees to the backup
      </Button>
    </div>
  ) : null;
}
