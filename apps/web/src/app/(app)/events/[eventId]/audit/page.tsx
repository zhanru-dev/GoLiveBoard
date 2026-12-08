import type { Metadata } from "next";
import { Suspense } from "react";

import { EventAuditPage } from "@/features/audit/event-audit-page";

export const metadata: Metadata = { title: "Audit trail" };

export default async function Page({
  params,
}: Readonly<{ params: Promise<{ eventId: string }> }>) {
  const { eventId } = await params;
  // As the workspace's trail does: while the page's code is on the way,
  // its heading shows rather than an empty main area.
  return (
    <Suspense
      fallback={
        <div className="grid gap-6">
          <h1 className="text-2xl font-semibold tracking-tight">Audit trail</h1>
          <p role="status">Loading…</p>
        </div>
      }
    >
      <EventAuditPage eventId={eventId} />
    </Suspense>
  );
}
