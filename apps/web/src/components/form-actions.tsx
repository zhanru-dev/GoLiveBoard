import type { ReactNode } from "react";

/**
 * A form's buttons at its foot, as the design package lays them out: a
 * rule above, the buttons on the right, the main one last.
 */
export function FormActions({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    // No class merging (cn): the public pages use this too, and their script
    // budget (NFR-3) has no room for tailwind-merge.
    <div
      className={`mt-1 flex flex-wrap items-center justify-end gap-2 border-t pt-4 ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

/** A disclosure's look: a bordered box that opens in place. */
export const DISCLOSURE =
  "group/disclosure rounded-[6px] border bg-card px-4 text-sm open:pb-4";

/** Its summary: the question, bold, with the marker before it. */
export const DISCLOSURE_SUMMARY =
  "flex min-h-12 cursor-pointer items-center gap-2 font-[650] text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 rounded-[4px]";
