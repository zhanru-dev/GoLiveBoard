import type { ReactNode } from "react";

/**
 * A page's title, what the page is for under it, and its main action on
 * the right (the design package's page header; Events has the same).
 */
export function PageHeader({
  title,
  description,
  actions,
}: Readonly<{
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}>) {
  return (
    <div className="mb-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="grid min-w-0 gap-2">
        <h1 className="type-h1 break-words">{title}</h1>
        {description === undefined ? null : (
          <p className="text-muted-foreground">{description}</p>
        )}
      </div>
      {actions}
    </div>
  );
}
