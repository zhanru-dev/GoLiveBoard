"use client";

import { useEffect } from "react";

/**
 * Tells `onDirtyChange` whether a form holds unsaved changes, and that it
 * no longer does once the form is gone.
 */
export function useReportDirty(
  dirty: boolean,
  onDirtyChange: ((dirty: boolean) => void) | undefined,
) {
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      onDirtyChange?.(false);
    },
    [onDirtyChange],
  );
}
