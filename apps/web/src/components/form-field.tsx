import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "cn";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FormFieldProps extends ComponentProps<typeof Input> {
  readonly label: string;
  readonly error?: string | undefined;
  readonly hint?: string;
  /** A control shown inside the input, at its end (a "Show" button). */
  readonly trailing?: ReactNode;
}

/**
 * A labelled input with its hint and error announced to screen readers
 * (aria-describedby), and marked invalid when there is an error.
 */
export function FormField({
  label,
  error,
  hint,
  trailing,
  id: givenId,
  className,
  ...input
}: FormFieldProps) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [
    hint === undefined ? null : hintId,
    error === undefined ? null : errorId,
  ]
    .filter((value) => value !== null)
    .join(" ");
  const control = (
    <Input
      id={id}
      aria-invalid={error !== undefined}
      aria-describedby={describedBy === "" ? undefined : describedBy}
      className={trailing === undefined ? className : cn("pr-16", className)}
      {...input}
    />
  );
  return (
    // content-start: beside a taller field (one with a hint), the rows stay
    // at the top instead of stretching, so the boxes of fields side by side
    // line up (the owner's newcomer test, 8 December 2026).
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {trailing === undefined ? (
        control
      ) : (
        <div className="relative">
          {control}
          <div className="absolute inset-y-0 right-1 flex items-center">
            {trailing}
          </div>
        </div>
      )}
      {hint === undefined ? null : (
        <p id={hintId} className="text-sm text-muted-foreground">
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
