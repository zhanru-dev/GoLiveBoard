"use client";

import { DISCLOSURE, DISCLOSURE_SUMMARY } from "@/components/form-actions";
import { Button } from "@/components/ui/button";
import { SAMPLE_STREAMS } from "@/lib/sample-streams";

/** The sample streams, each one click from the main or the backup field. */
export function SampleStreams({
  onUseMain,
  onUseBackup,
}: Readonly<{
  onUseMain: (url: string) => void;
  onUseBackup: (url: string) => void;
}>) {
  return (
    <details className={DISCLOSURE}>
      <summary className={DISCLOSURE_SUMMARY}>
        Just testing? Use a sample stream
      </summary>
      <p className="text-muted-foreground">
        Free public test streams, run by others, not by GoLiveBoard: for trying
        things out, not for a real event. Pick one, then save and check.
      </p>
      <ul className="mt-2 grid gap-3">
        {SAMPLE_STREAMS.map((sample) => (
          <li key={sample.url} className="grid gap-1.5">
            <span>
              <span className="font-medium">{sample.kind}</span>, from{" "}
              {sample.by}. {sample.note}
            </span>
            <code className="break-all select-all">{sample.url}</code>
            <span className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Use ${sample.kind.toLowerCase()} as the video link`}
                onClick={() => {
                  onUseMain(sample.url);
                }}
              >
                Use as the video link
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Use ${sample.kind.toLowerCase()} as the backup`}
                onClick={() => {
                  onUseBackup(sample.url);
                }}
              >
                Use as the backup
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
