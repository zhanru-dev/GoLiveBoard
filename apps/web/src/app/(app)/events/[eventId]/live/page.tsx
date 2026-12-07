import type { Metadata } from "next";

import { OpsRoomPage } from "@/features/ops-room/ops-room-page";

export const metadata: Metadata = { title: "Operations room" };

export default async function Page({
  params,
}: Readonly<{ params: Promise<{ eventId: string }> }>) {
  const { eventId } = await params;
  // Read at request time, as Launch Control's page does: "" means none.
  const testStream = process.env.DEMO_STREAM_URL;
  return (
    <OpsRoomPage
      eventId={eventId}
      testStreamUrl={testStream === "" ? undefined : testStream}
    />
  );
}
