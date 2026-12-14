import type { ReactNode } from "react";

/** The title of a sign-in page, and what the page is for under it. */
export function AuthHeading({
  title,
  lead,
}: Readonly<{ title: string; lead?: ReactNode }>) {
  return (
    <div className="grid gap-2">
      <h1 className="text-[30px] leading-tight font-[720] tracking-[-0.03em]">
        {title}
      </h1>
      {lead === undefined ? null : (
        <p className="text-sm text-muted-foreground">{lead}</p>
      )}
    </div>
  );
}
