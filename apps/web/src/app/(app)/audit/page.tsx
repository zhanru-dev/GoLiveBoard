import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuditPage } from "@/features/audit/audit-page";

export const metadata: Metadata = { title: "Audit trail" };

export default async function Page({
  searchParams,
}: Readonly<{ searchParams: Promise<{ eventId?: string | string[] }> }>) {
  // One event's trail is a page of the event now: links made before it
  // (bookmarks, mails) land there.
  const { eventId } = await searchParams;
  if (typeof eventId === "string" && eventId !== "") {
    redirect(`/events/${encodeURIComponent(eventId)}/audit`);
  }
  // The boundary's fallback is rendered here, on the server, so it needs
  // none of the page's code: while that code is still on the way (moving
  // here from another page), the heading shows instead of an empty main
  // area.
  return (
    <Suspense
      fallback={
        <div className="grid gap-6">
          <h1 className="text-2xl font-semibold tracking-tight">Audit trail</h1>
          <p role="status">Loading…</p>
        </div>
      }
    >
      <AuditPage />
    </Suspense>
  );
}
