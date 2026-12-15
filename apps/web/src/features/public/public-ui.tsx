import type { VariantProps } from "class-variance-authority";
import { clsx } from "cn/lite";
import { type ComponentProps, type ReactNode, useId } from "react";

import { buttonVariants } from "@/components/ui/button-variants";

/*
 * The public event page's few controls, styled like the app's (Button,
 * FormField, Alert) but without what those carry: Radix, and the Tailwind
 * class-merging engine, which alone would weigh more than this page's own
 * code. The page has a JavaScript budget of 150 kB compressed (NFR-3), most
 * of which React and Next.js take. Nothing here needs merging: no caller
 * passes classes that conflict with these.
 */

export function PublicButton({
  className,
  variant = "default",
  size = "default",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
}

/** A labelled input with its error, announced to screen readers. */
export function PublicField({
  label,
  hint,
  error,
  className,
  ...input
}: ComponentProps<"input"> & {
  readonly label: string;
  /** Said under the field and read with it. */
  readonly hint?: string | undefined;
  readonly error?: string | undefined;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [
    hint === undefined ? undefined : hintId,
    error === undefined ? undefined : errorId,
  ]
    .filter((part) => part !== undefined)
    .join(" ");
  return (
    <div className="grid gap-2">
      <label
        htmlFor={id}
        className="flex items-center gap-2 text-sm leading-none font-[650] select-none"
      >
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        className={clsx(
          // The design package's field: 39 px, 6 px corners, the field edge.
          "min-h-[39px] w-full min-w-0 rounded-[6px] border border-input bg-card px-[11px] py-[9px] text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 max-[850px]:min-h-11",
          className,
        )}
        {...input}
      />
      {hint === undefined ? null : (
        <p id={hintId} className="text-xs font-[650] text-foreground">
          {hint}
        </p>
      )}
      {error === undefined ? null : (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** A boxed message: a status, or an error (`role="alert"`). */
export function PublicNotice({
  role,
  children,
}: Readonly<{ role: "status" | "alert"; children: ReactNode }>) {
  return (
    <div
      role={role}
      className={clsx(
        "grid w-full gap-2 rounded-[6px] border border-l-[3px] px-4 py-[13px] text-left text-sm [&_a]:underline [&_a]:underline-offset-3",
        role === "alert"
          ? "border-l-danger bg-danger-soft text-danger"
          : "border-l-primary bg-card text-card-foreground",
      )}
    >
      {children}
    </div>
  );
}
