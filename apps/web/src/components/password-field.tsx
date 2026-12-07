"use client";

import { type ComponentProps, useEffect, useId, useState } from "react";

import { FormField } from "@/components/form-field";
import { buttonVariants } from "@/components/ui/button-variants";

type PasswordFieldProps = Omit<
  ComponentProps<typeof FormField>,
  "type" | "trailing"
>;

/**
 * A password field with a "Show" button, so a person can check what they
 * typed instead of typing it twice. It hides the password again when its
 * form is sent, so the browser never takes it from a plain-text field.
 */
export function PasswordField({ id, ...field }: PasswordFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [shown, setShown] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const input = document.getElementById(inputId);
    const form = input instanceof HTMLInputElement ? input.form : null;
    if (!(input instanceof HTMLInputElement) || form === null) {
      return;
    }
    const hide = () => {
      // At once, before anything reads the form; the state follows.
      input.type = "password";
      setShown(false);
    };
    form.addEventListener("submit", hide);
    return () => {
      form.removeEventListener("submit", hide);
    };
  }, [inputId]);

  const toggle = () => {
    setShown(!shown);
    setAnnouncement(
      shown ? "Your password is hidden." : "Your password is shown.",
    );
  };

  return (
    <FormField
      {...field}
      id={inputId}
      type={shown ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <>
          <button
            type="button"
            aria-controls={inputId}
            onClick={toggle}
            className={buttonVariants({ variant: "ghost", size: "xs" })}
          >
            {/* One text for screen readers: "Show password", not "Showpassword". */}
            <span aria-hidden="true">{shown ? "Hide" : "Show"}</span>
            <span className="sr-only">
              {shown ? "Hide password" : "Show password"}
            </span>
          </button>
          <span aria-live="polite" className="sr-only">
            {announcement}
          </span>
        </>
      }
    />
  );
}
