import type { Metadata } from "next";

import { InvitesPage } from "@/features/admin/invites-page";

export const metadata: Metadata = { title: "Invite codes" };

export default function Page() {
  return <InvitesPage />;
}
