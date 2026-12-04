import type { Metadata } from "next";
import { Suspense } from "react";

import { AuditPage } from "@/features/audit/audit-page";

export const metadata: Metadata = { title: "Audit trail" };

export default function Page() {
  // The page reads the query string, which needs a Suspense boundary. Its
  // fallback is rendered here, on the server, so it needs none of the
  // page's code: while that code is still on the way (moving here from
  // another page), the heading shows instead of an empty main area.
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
