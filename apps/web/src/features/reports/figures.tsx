/**
 * A figure of a report: a term, its value and, if any, its share, and a
 * note under it (how it compares with what was expected). A card of its
 * own, or `bare` inside a panel.
 */
export function Figure({
  term,
  value,
  share: part,
  note,
  bare = false,
}: Readonly<{
  term: string;
  value: number;
  share?: string;
  note?: string;
  bare?: boolean;
}>) {
  return (
    <div
      className={`grid content-start gap-2 ${bare ? "" : "rounded-lg border bg-card px-5 py-4 max-[560px]:px-4"}`}
    >
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="text-[28px] tabular-nums leading-none font-[720] tracking-[-0.03em]">
        {value}
        {part === undefined ? null : (
          <span className="ml-2 text-sm font-normal tracking-normal text-muted-foreground">
            {part}
          </span>
        )}
      </dd>
      {note === undefined ? null : (
        <dd className="text-xs text-muted-foreground">{note}</dd>
      )}
    </div>
  );
}

/** A figure as a line of a panel's list: the term, then its value. */
export function FigureRow({
  term,
  value,
  share: part,
}: Readonly<{ term: string; value: number; share?: string }>) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-3 first:pt-0 last:border-0 last:pb-0">
      <dt className="text-sm">{term}</dt>
      <dd className="text-sm font-[650] tabular-nums">
        {value}
        {part === undefined ? null : (
          <span className="ml-2 font-normal text-muted-foreground">{part}</span>
        )}
      </dd>
    </div>
  );
}

/**
 * "63% of the 400 expected" (#2), or nothing when no attendance was
 * expected.
 */
export function ofExpected(
  part: number,
  expected: number | null,
): string | undefined {
  return expected === null
    ? undefined
    : `${String(Math.round((part / expected) * 100))}% of the ${expected.toLocaleString("en-GB")} expected`;
}

/** "(80%)", or nothing of zero. */
export function share(part: number, whole: number): string | undefined {
  return whole === 0
    ? undefined
    : `(${String(Math.round((part / whole) * 100))}%)`;
}
