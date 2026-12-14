"use client";

import {
  DemoResetRequested,
  DemoResetStatus,
  EventPage,
} from "@goliveboard/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { Check, Info, LoaderCircle, X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { RefObject } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PageLink } from "@/components/page-link";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";

import { useMe } from "../shell/me-context";
import { demoGuideSteps, type DemoStep } from "./demo-guide-steps";
import { forget, PUBLIC, useRemembered } from "./visits";

/** The guide's steps while the demo's event is still taking part. */
const ALL_STEPS = 5;

/**
 * The demo guide's steps, from the demo's events and what this browser has
 * done: each page records its own visit (visits.ts), so the guide's ticks
 * do not depend on the guide being open.
 */
export function useDemoGuideSteps(): {
  steps: DemoStep[];
  done: number;
  next: DemoStep | undefined;
} {
  const { workspaceId } = useMe().activeWorkspace;
  const events = useQuery({
    queryKey: ["demo-guide", workspaceId, "events"],
    queryFn: ({ signal }) =>
      api("/events?limit=100", { schema: EventPage, workspaceId, signal }),
  });
  const steps = demoGuideSteps({
    events: events.data?.items,
    openedLaunchControl: useRemembered(workspaceId, "launch-control", false),
    tickedTask: useRemembered(workspaceId, "task-done", false),
    registered: useRemembered(PUBLIC, "registered", false),
    triaged: useRemembered(workspaceId, "triage", false),
    openedReport: useRemembered(workspaceId, "report", false),
  });
  return {
    steps,
    done: steps.filter((step) => step.done).length,
    next: steps.find((step) => !step.done),
  };
}

/**
 * "Try it in 2 minutes": the demo workspace's guide (docs/design/
 * learnability.md). Five steps through the real features, each ticked by
 * doing it. Since the UI rebuild (docs/design/ui-rebuild) it opens on
 * demand, in a drawer (DemoGuideDrawer), from the Demo guide button in the
 * top bar or the Guide button of the Events page's demo notice; the
 * notice keeps the next step one tap away (the first-use report, December
 * 2026).
 */
export function DemoGuide() {
  const { workspaceId } = useMe().activeWorkspace;
  const { steps, done } = useDemoGuideSteps();
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        <span className="figures text-foreground">
          {done} of {steps.length}
        </span>{" "}
        done.{" "}
        {steps.length === ALL_STEPS
          ? "Five things that show what GoLiveBoard does. Each ticks itself when you have done it."
          : "The demo's event has ended, so the steps that need it are gone. Start the demo again to try them."}
      </p>
      <ol>
        {steps.map((step, index) => (
          <GuideStep key={step.id} step={step} number={index + 1} />
        ))}
      </ol>
      <StartAgain workspaceId={workspaceId} />
    </div>
  );
}

/**
 * The guide in a drawer at the side of the screen: a modal dialog, so the
 * keyboard stays in it, Escape closes it, and focus goes back to the
 * button that opened it.
 */
export function DemoGuideDrawer({
  open,
  onOpenChange,
  opener,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What opened it (the top bar's button, the notice's): focus goes back there. */
  opener?: RefObject<HTMLElement | null>;
}>) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0c1626a0] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-50 flex w-[min(25rem,100vw)] flex-col gap-4 overflow-y-auto border-l bg-card p-6 text-card-foreground shadow-[0_20px_90px_#0e1b3a40] outline-none max-[560px]:p-4"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            // Opened from state, not a Radix trigger: Radix cannot know
            // where to go back to, the shell does.
            if (opener?.current) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="type-h2">Try it in 2 minutes</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close the guide">
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <DemoGuide />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * The demo's notice on the Events page: that the workspace is shared and
 * reset (its exact words, also in the top bar as Demo · 03:00 UK), the
 * next step of the guide one tap away, and the guide itself.
 */
export function DemoNotice({
  onOpenGuide,
}: Readonly<{ onOpenGuide: () => void }>) {
  const { next } = useDemoGuideSteps();
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-[6px] border border-l-[3px] border-l-warning bg-warning-soft px-4 py-[13px]">
      <Info
        aria-hidden="true"
        className="mt-0.5 size-4.5 shrink-0 text-warning"
      />
      <div className="grid min-w-0 flex-1 gap-2">
        <p role="note" className="text-sm">
          <strong className="font-[650]">A shared demo workspace:</strong>{" "}
          others see your changes. Resets daily at 03:00 UK time.
        </p>
        {next === undefined ? null : (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span>
              <span className="text-muted-foreground">Next: </span>
              {next.title}
            </span>
            <NextStepLink step={next} />
          </p>
        )}
      </div>
      <Button variant="outline" size="sm" onClick={onOpenGuide}>
        Guide
      </Button>
    </div>
  );
}

/** What the guide ticks from this browser's visits, cleared to start again. */
const GUIDE_VISITS = [
  "launch-control",
  "task-done",
  "triage",
  "report",
] as const;

/** How often the guide asks whether the demo has started again. */
export const RESET_POLL_MS = 1000;
/** How long the guide waits before it says the reset is taking too long. */
const RESET_PATIENCE_MS = 60_000;

/** The reset was asked for, but has not finished in RESET_PATIENCE_MS. */
class StillStarting extends Error {
  constructor() {
    super(
      "The demo is taking longer than usual to start again. Try again in a minute.",
    );
  }
}

/**
 * Waits for the demo to have started again after a request made at
 * `requestedAt`: the worker resets it, and the API says when it last did.
 */
async function startedAgain(
  workspaceId: string,
  requestedAt: string,
  deadline: number,
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, RESET_POLL_MS));
  const { resetAt } = await api("/demo/reset", {
    schema: DemoResetStatus,
    workspaceId,
  });
  if (resetAt !== null && Date.parse(resetAt) >= Date.parse(requestedAt)) {
    return;
  }
  if (Date.now() >= deadline) {
    throw new StillStarting();
  }
  await startedAgain(workspaceId, requestedAt, deadline);
}

/**
 * Starts the shared demo over (independent review, December 2026: once a
 * visitor had taken the guided event live, the next could not prepare it
 * until the nightly reset). It is everyone's demo, so it asks first. The
 * worker does it, so the guide says it is under way until it is done.
 */
function StartAgain({ workspaceId }: Readonly<{ workspaceId: string }>) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const reset = useMutation({
    mutationFn: async () => {
      const { requestedAt } = await api("/demo/reset", {
        method: "POST",
        schema: DemoResetRequested,
        workspaceId,
      });
      await startedAgain(
        workspaceId,
        requestedAt,
        Date.now() + RESET_PATIENCE_MS,
      );
    },
    onSuccess: async () => {
      for (const visit of GUIDE_VISITS) {
        forget(workspaceId, visit);
      }
      forget(PUBLIC, "registered");
      await queryClient.invalidateQueries();
      router.push("/events");
      toast.success("The demo is back as it was. Start with step 1.");
    },
    onError: (failure) =>
      toast.error(
        failure instanceof StillStarting
          ? failure.message
          : errorMessage(failure),
      ),
  });
  return (
    <>
      <StartAgainDialog
        pending={reset.isPending}
        onConfirm={() => {
          reset.mutate();
        }}
      />
      {reset.isPending ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          />
          Starting the demo again. This takes a few seconds.
        </p>
      ) : null}
    </>
  );
}

function StartAgainDialog({
  pending,
  onConfirm,
}: Readonly<{ pending: boolean; onConfirm: () => void }>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="link"
          size="sm"
          className="mt-2 px-0"
          disabled={pending}
        >
          Start the demo again
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Start the demo again?</AlertDialogTitle>
          <AlertDialogDescription>
            Every change made in the demo, by anyone, is undone, and its events
            are back as they were. The demo is shared: others using it right now
            see it start again too.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Start again</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The next step's action, as a button-like link. */
function NextStepLink({ step }: Readonly<{ step: DemoStep }>) {
  const className = cn(
    buttonVariants({ size: "sm" }),
    // Wraps, rather than run off a 320 px phone.
    "h-auto min-h-9 max-w-full shrink py-1.5 text-left whitespace-normal",
  );
  return step.external === true ? (
    <a href={step.href} target="_blank" rel="noreferrer" className={className}>
      {step.action}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <PageLink href={step.href} className={className}>
      {step.action}
    </PageLink>
  );
}

function GuideStep({
  step,
  number,
}: Readonly<{ step: DemoStep; number: number }>) {
  const linkClass = "text-sm font-semibold text-primary hover:underline";
  return (
    <li className="flex gap-3 border-t py-3">
      {step.done ? (
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
          <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
          <span className="sr-only">Done:</span>
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="figures flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground"
        >
          {number}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-1">
        <span
          className={
            step.done
              ? "text-sm font-semibold text-subtle-foreground line-through"
              : "text-sm font-semibold"
          }
        >
          {step.title}
        </span>
        <span className="text-sm leading-relaxed text-muted-foreground">
          {step.what}
        </span>
        {step.external === true ? (
          <a
            href={step.href}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            {step.action}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <PageLink href={step.href} className={linkClass}>
            {step.action}
          </PageLink>
        )}
      </span>
    </li>
  );
}
