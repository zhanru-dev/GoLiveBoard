import type { ReactNode } from "react";

import { Term } from "@/components/term";
import type { GlossaryTerm } from "@/lib/glossary";

/**
 * One Launch Control section. Its id is the anchor that readiness next
 * actions link to (ReadinessSection, lower-case with hyphens). It opens
 * with why it matters (docs/design/learnability.md), and can explain the
 * term it is named after.
 */
export function Section({
  id,
  title,
  description,
  term,
  children,
}: Readonly<{
  id: string;
  title: string;
  description?: string;
  term?: GlossaryTerm;
  children: ReactNode;
}>) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      // In the editor's panel, which is the card: no box of its own.
      className="grid min-w-0 scroll-mt-6 gap-5"
    >
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center">
          <h2 id={`${id}-heading`} className="type-h2">
            {title}
          </h2>
          {term === undefined ? null : <Term term={term} label={title} />}
        </div>
        {description === undefined ? null : (
          <p className="max-w-prose leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}
