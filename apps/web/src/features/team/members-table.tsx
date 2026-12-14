"use client";

import { Member, type Role } from "@goliveboard/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";

import { useMe } from "../shell/me-context";
import { ROLE_LABELS, ROLES, teamKeys } from "./roles";

const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? (error.problem.detail ?? error.problem.title)
    : "Something went wrong.";

export function MembersTable() {
  const me = useMe();
  const isOwner = me.activeWorkspace.role === "OWNER";
  const { workspaceId } = me.activeWorkspace;
  const queryClient = useQueryClient();
  const members = useQuery({
    queryKey: teamKeys.members(workspaceId),
    queryFn: ({ signal }) =>
      api("/workspace/members", {
        schema: z.array(Member),
        workspaceId,
        signal,
      }),
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: teamKeys.members(workspaceId) });

  const changeRole = useMutation({
    mutationFn: ({
      membershipId,
      role,
    }: {
      membershipId: string;
      role: Role;
    }) =>
      api(`/workspace/members/${membershipId}`, {
        method: "PATCH",
        body: { role },
        workspaceId,
      }),
    onSuccess: () => toast.success("Role changed"),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (membershipId: string) =>
      api(`/workspace/members/${membershipId}`, {
        method: "DELETE",
        workspaceId,
      }),
    onSuccess: () => toast.success("Member removed"),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: refresh,
  });

  if (members.isPending) {
    return (
      <p role="status" className="px-5 py-4">
        Loading members…
      </p>
    );
  }
  if (members.isError) {
    return (
      <p role="alert" className="px-5 py-4">
        Could not load the members. {errorMessage(members.error)}
      </p>
    );
  }
  return (
    <Table scrollLabel="Members">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          {isOwner ? (
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.data.map((member) => (
          <TableRow key={member.membershipId}>
            <TableCell>
              <span className="flex items-center gap-2.5 font-[650]">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-secondary text-xs font-bold text-secondary-foreground"
                >
                  {initials(member.name)}
                </span>
                {member.name}
              </span>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {member.email}
            </TableCell>
            <TableCell>
              {isOwner ? (
                <Select
                  value={member.role}
                  onValueChange={(role) => {
                    changeRole.mutate({
                      membershipId: member.membershipId,
                      role: role as Role,
                    });
                  }}
                >
                  <SelectTrigger
                    aria-label={`Role of ${member.name}`}
                    className="w-36"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant="outline">{ROLE_LABELS[member.role]}</Badge>
              )}
            </TableCell>
            {isOwner ? (
              <TableCell className="text-right">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" size="sm">
                      Remove
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remove {member.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        They lose access to this workspace at once and are
                        signed out of it.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => {
                          remove.mutate(member.membershipId);
                        }}
                      >
                        Remove
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** "AL" for "Ada Lovelace": the first letters of the first two words. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word !== "")
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}
