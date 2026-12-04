"use client";

import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Every part of the event, out of the way until asked for (independent
 * review, December 2026: below the current task, every module was still
 * open, and a phone page ran past 6,000 pixels). Closed, nothing inside is
 * rendered. `target` names a section to show: opening it scrolls there.
 */
export function AllSettings({
  open,
  onOpenChange,
  target,
  children,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The id of the section asked for, if one was. */
  target?: string;
  children: ReactNode;
}>) {
  const id = useId();
  useEffect(() => {
    if (open && target !== undefined) {
      document.getElementById(target)?.scrollIntoView({ block: "start" });
    }
  }, [open, target]);
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <Button
          variant="outline"
          className="justify-self-start"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => {
            onOpenChange(!open);
          }}
        >
          All settings
          <ChevronDown
            aria-hidden="true"
            className={cn("transition-transform", open && "rotate-180")}
          />
        </Button>
        <p className="text-sm text-muted-foreground">
          The runbook, who can attend, the stream, the holding slate, the
          audience, chat and Q&amp;A, and the event&apos;s details.
        </p>
      </div>
      {open ? (
        <div id={id} className="grid gap-8">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Whether All settings is open, and which section was asked for. A link to
 * a section (`#stream`, say) opens it there, on arrival or later.
 */
export function useAllSettings(forceOpen: boolean) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string | undefined>();
  useEffect(() => {
    const follow = () => {
      const hash = window.location.hash.slice(1);
      if (hash !== "") {
        setTarget(hash);
        setOpen(true);
      }
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => {
      window.removeEventListener("hashchange", follow);
    };
  }, []);
  return {
    open: open || forceOpen,
    target,
    setOpen: (next: boolean) => {
      setOpen(next);
      if (!next) {
        setTarget(undefined);
      }
    },
    /** Opens All settings at the section with this id. */
    show: (section: string) => {
      setTarget(section);
      setOpen(true);
    },
  };
}
