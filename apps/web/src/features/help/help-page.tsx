"use client";

import { useId, useState } from "react";

import { PageHeader } from "@/components/page-header";

import { searchFeatures } from "./features";

const ACCENTS: Readonly<Record<string, string>> = {
  before: "bg-primary text-primary-foreground",
  during: "bg-live text-live-foreground",
  after: "bg-success text-white",
  workspace: "bg-foreground text-background",
};

/** Every feature on one page, searchable (docs/design/learnability.md). */
export function HelpPage() {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const groups = searchFeatures(query);
  const count = groups.reduce((sum, group) => sum + group.features.length, 0);
  return (
    <div className="mx-auto grid w-full max-w-[916px] gap-6">
      <PageHeader
        title="Help and features"
        description="An online event in three parts: get it ready, run it live, learn from it. Each feature says where to find it."
      />
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="grid gap-2 border-b p-4">
          <label htmlFor={searchId} className="text-sm font-[650]">
            Search the features
          </label>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
            placeholder="e.g. webhook, invite, report"
            className="min-h-[42px] w-full rounded-[6px] border border-input bg-card px-[11px] py-[9px] text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          <p
            role="status"
            className="text-xs text-muted-foreground empty:hidden"
          >
            {query.trim() === ""
              ? ""
              : `${String(count)} ${count === 1 ? "feature" : "features"} found`}
          </p>
        </div>
        <div className="grid px-5 max-[560px]:px-4">
          {groups.map((group, index) => (
            <section
              key={group.id}
              aria-labelledby={`${group.id}-heading`}
              className="grid gap-1 border-b py-5 last:border-0"
            >
              <h2
                id={`${group.id}-heading`}
                className="eyebrow flex items-center gap-2 text-muted-foreground"
              >
                <span
                  aria-hidden="true"
                  className={`figures flex size-5 items-center justify-center rounded-full text-[10px] ${ACCENTS[group.id] ?? ""}`}
                >
                  {index + 1}
                </span>
                {group.title}
              </h2>
              <ul className="grid">
                {group.features.map((feature) => (
                  <li
                    key={feature.name}
                    className="grid gap-1 border-b py-4 last:border-0 last:pb-0"
                  >
                    <h3 className="type-h3 font-[650]">{feature.name}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {feature.what}
                    </p>
                    <p className="text-xs font-medium text-subtle-foreground">
                      Where: {feature.where}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {count === 0 ? (
            <p className="py-5 text-muted-foreground">
              Nothing matches. Try another word, or browse with the search
              empty.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
