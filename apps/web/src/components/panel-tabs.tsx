"use client";

import { cn } from "cn";
import { type ReactNode, useId, useState } from "react";

export interface PanelTab {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
  /** What the count counts, said after it, e.g. "open". */
  readonly countLabel?: string;
  readonly panel: ReactNode;
}

/**
 * Tabs (WAI-ARIA tabs pattern: the arrow keys move between them). Every
 * panel stays mounted, so a half-written message, answer or poll survives
 * a switch. The panel beside the picture, in the operations room and on
 * the watch page (the owner's walkthrough, December 2026).
 */
export function PanelTabs({
  label,
  tabs,
}: Readonly<{ label: string; tabs: readonly PanelTab[] }>) {
  const [selected, setSelected] = useState(tabs[0]?.id ?? "");
  const baseId = useId();
  const select = (index: number) => {
    const tab = tabs[(index + tabs.length) % tabs.length];
    if (tab !== undefined) {
      setSelected(tab.id);
      document.getElementById(`${baseId}-tab-${tab.id}`)?.focus();
    }
  };
  return (
    <div className="grid min-h-0 gap-3">
      <div role="tablist" aria-label={label} className="flex gap-1 border-b">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === selected}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={tab.id === selected ? 0 : -1}
            className={cn(
              "-mb-px min-h-11 border-b-2 px-3 text-sm font-medium",
              tab.id === selected
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              setSelected(tab.id);
            }}
            onKeyDown={(key) => {
              if (key.key === "ArrowRight") {
                key.preventDefault();
                select(index + 1);
              } else if (key.key === "ArrowLeft") {
                key.preventDefault();
                select(index - 1);
              }
            }}
          >
            {tab.label}
            {/* The space keeps the name "Chat 4", not "Chat4". */}
            {tab.count === undefined ? null : " "}
            {tab.count === undefined ? null : (
              <span className="figures text-xs text-muted-foreground">
                {tab.count}
                {tab.countLabel === undefined ? "" : ` ${tab.countLabel}`}
              </span>
            )}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${baseId}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== selected}
          className="min-h-0"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
