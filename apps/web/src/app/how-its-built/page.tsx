import type { Metadata } from "next";

import { HowBuiltPage } from "@/features/how-built/how-built-page";

export const metadata: Metadata = {
  title: "How it's built",
  description:
    "The engineering behind GoLiveBoard: architecture, decisions and their costs, the release pipeline, and the evidence.",
};

export default function Page() {
  // Read at request time, as the home page does.
  return <HowBuiltPage demoMode={process.env.DEMO_MODE === "true"} />;
}
