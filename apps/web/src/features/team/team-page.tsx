"use client";

import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";

import { useMe } from "../shell/me-context";
import { InviteForm, PendingInvitations } from "./invitations";
import { MembersTable } from "./members-table";

export function TeamPage() {
  const me = useMe();
  const isOwner = me.activeWorkspace.role === "OWNER";
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Team"
        description="Who belongs to this workspace, and what each of them may do."
      />
      <Panel title="Members" flush>
        <MembersTable />
      </Panel>
      {isOwner ? (
        <>
          <Panel title="Invite someone">
            <InviteForm />
          </Panel>
          <Panel title="Pending invitations" flush>
            <PendingInvitations />
          </Panel>
        </>
      ) : null}
    </div>
  );
}
