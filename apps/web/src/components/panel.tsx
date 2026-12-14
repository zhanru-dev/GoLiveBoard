import { cn } from "cn";
import { type ReactNode, useId } from "react";

/**
 * A titled card of a page (the design package's panel): the title in a bar
 * with an optional action on its right, then the content, padded unless
 * `flush` (a table or list that runs to the card's edges). It is a region
 * named by its title.
 */
export function Panel({
  title,
  action,
  flush = false,
  level = 2,
  className,
  children,
}: Readonly<{
  title: ReactNode;
  action?: ReactNode;
  flush?: boolean;
  level?: 2 | 3;
  className?: string;
  children: ReactNode;
}>) {
  const id = useId();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "min-w-0 overflow-hidden rounded-lg border bg-card",
        className,
      )}
    >
      <div className="flex min-h-[54px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-5 py-3 max-[560px]:px-4">
        <Heading id={id} className="type-h3 font-[650]">
          {title}
        </Heading>
        {action}
      </div>
      {flush ? children : <div className="p-5 max-[560px]:p-4">{children}</div>}
    </section>
  );
}

/** A panel's line when it has nothing to list, inside a flush panel. */
export function PanelEmpty({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p className="px-5 py-4 text-muted-foreground max-[560px]:px-4">
      {children}
    </p>
  );
}
