"use client";

import { Workspace } from "@goliveboard/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import { useMe } from "../shell/me-context";
import { Deliveries } from "./deliveries";
import { EndpointForm } from "./endpoint-form";
import { EndpointsList } from "./endpoints-list";
import { integrationKeys } from "./keys";
import { SecretNotice } from "./secret-notice";

/** Webhooks (FR-RC-2): Owners only, as in the API. */
export function IntegrationsPage() {
  const me = useMe();
  const [secret, setSecret] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | undefined>();
  if (me.activeWorkspace.role !== "OWNER") {
    return (
      <div className="grid gap-6">
        <PageHeader title="Integrations" />
        <p className="rounded-lg border bg-card p-5">
          Only the workspace&apos;s Owners manage webhooks.
        </p>
      </div>
    );
  }
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Integrations"
        description="GoLiveBoard sends a signed POST to each endpoint when what it subscribes to happens, and retries for about two hours."
      />
      {secret === undefined ? null : (
        <SecretNotice
          secret={secret}
          onDone={() => {
            setSecret(undefined);
          }}
        />
      )}
      <Panel title="Webhook endpoints" flush>
        <EndpointsList
          selected={selected}
          onSelect={setSelected}
          onSecret={setSecret}
        />
      </Panel>
      {selected === undefined ? null : (
        <Panel title="Deliveries" flush>
          <Deliveries endpointId={selected} />
        </Panel>
      )}
      <Panel title="Add an endpoint">
        <EndpointForm onCreated={setSecret} />
      </Panel>
      <PersonalData />
    </div>
  );
}

function PersonalData() {
  const { workspaceId } = useMe().activeWorkspace;
  const queryClient = useQueryClient();
  const workspace = useQuery({
    queryKey: integrationKeys.workspace(workspaceId),
    queryFn: ({ signal }) =>
      api("/workspace", { schema: Workspace, workspaceId, signal }),
  });
  const change = useMutation({
    mutationFn: (include: boolean) =>
      api("/workspace", {
        method: "PATCH",
        body: { webhooksIncludePersonalData: include },
        schema: Workspace,
        workspaceId,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(integrationKeys.workspace(workspaceId), updated);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Panel title="Personal data">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-primary"
          disabled={workspace.data === undefined || change.isPending}
          checked={workspace.data?.webhooksIncludePersonalData ?? false}
          onChange={(event) => {
            change.mutate(event.target.checked);
          }}
        />
        <span>
          Include the attendee&apos;s name and email address in
          attendee.registered webhooks.
          <span className="mt-1 block text-xs text-muted-foreground">
            Off by default. Never sent for an attendee who has asked to be
            erased.
          </span>
        </span>
      </label>
    </Panel>
  );
}
