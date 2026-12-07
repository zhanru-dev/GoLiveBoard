/**
 * A figure of a report: a term, its value and, if any, its share, and a
 * note under it (how it compares with what was expected).
 */
export function Figure({
  term,
  value,
  share: part,
  note,
}: Readonly<{ term: string; value: number; share?: string; note?: string }>) {
  return (
    <div className="rounded-lg border p-4">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="text-2xl font-semibold">
        {value}
        {part === undefined ? null : (
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {part}
          </span>
        )}
      </dd>
      {note === undefined ? null : (
        <dd className="text-sm text-muted-foreground">{note}</dd>
      )}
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
