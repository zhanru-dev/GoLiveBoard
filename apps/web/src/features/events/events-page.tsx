"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { DemoNotice } from "../onboarding/demo-guide";
import { GettingStarted } from "../onboarding/getting-started";
import { useOpenDemoGuide } from "../shell/demo-guide-control";
import { useMe } from "../shell/me-context";
import { EventFilters } from "./event-filters";
import type { EventListFilters } from "./event-list-filters";
import { EventsTable } from "./events-table";
import { LiveNow } from "./live-now";

/** FR-EV-3: the workspace's events, searchable and filterable. */
export function EventsPage() {
  const { role } = useMe().activeWorkspace;
  const [filters, setFilters] = useState<EventListFilters>({});
  // Clearing from the list's empty state also empties the fields.
  const [filtersKey, setFiltersKey] = useState(0);
  // In the demo: that it is shared and reset, its next step, its guide.
  const openGuide = useOpenDemoGuide();
  return (
    <div className="grid gap-4">
      <div className="mb-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="grid gap-2">
          <h1 className="type-h1">Events</h1>
          <p className="text-muted-foreground">
            Prepare upcoming events, operate live broadcasts and review
            completed sessions.
          </p>
        </div>
        {role === "ANALYST" ? null : (
          <Button asChild className="max-[850px]:w-full">
            <Link href="/events/new">
              <Plus aria-hidden="true" />
              New event
            </Link>
          </Button>
        )}
      </div>
      {openGuide === undefined ? null : <DemoNotice onOpenGuide={openGuide} />}
      <GettingStarted />
      <LiveNow />
      <EventsTable
        filters={filters}
        onClearFilters={() => {
          setFilters({});
          setFiltersKey((key) => key + 1);
        }}
      >
        <EventFilters key={filtersKey} onChange={setFilters} />
      </EventsTable>
    </div>
  );
}
