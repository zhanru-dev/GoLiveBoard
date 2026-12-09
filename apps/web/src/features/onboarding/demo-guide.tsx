"use client";

import {
  DemoResetRequested,
  DemoResetStatus,
  EventPage,
} from "@goliveboard/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { Check, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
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
import { forget, PUBLIC, remember, useRemembered } from "./visits";

/** The guide's steps while the demo's event is still taking part. */
const ALL_STEPS = 5;

/** Where the guide sits beside the page (Tailwind's `xl`), not above it. */
const SIDE_BY_SIDE = "(min-width: 80rem)";

function subscribeToWidth(onChange: () => void): () => void {
  const query = window.matchMedia(SIDE_BY_SIDE);
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
}

/**
 * Whether the guide sits beside the page. The server cannot know, and
 * renders it folded: unfolding a column beside the page moves nothing,
 * folding one above it would move everything.
 */
function useSideBySide(): boolean {
  return useSyncExternalStore(
    subscribeToWidth,
    () => window.matchMedia(SIDE_BY_SIDE).matches,
    () => false,
  );
}

/**
 * "Try it in 2 minutes": the demo workspace's guide (docs/design/
 * learnability.md). Five steps through the real features, each ticked by
 * doing it; folded away and back with the summary, remembered. Beside the
 * page it starts open; above the page (a phone, a narrow window) it starts
 * as its one-line summary, so the page itself comes first.
 */
export function DemoGuide({
  compact = false,
}: Readonly<{ compact?: boolean }> = {}) {
  const { workspaceId } = useMe().activeWorkspace;
  const events = useQuery({
    queryKey: ["demo-guide", workspaceId, "events"],
    queryFn: ({ signal }) =>
      api("/events?limit=100", { schema: EventPage, workspaceId, signal }),
  });
  const wide = useSideBySide();
  const sideBySide = wide && !compact;
  const closed = useRemembered(workspaceId, "demo-guide-closed", false);
  const opened = useRemembered(workspaceId, "demo-guide-opened", false);
  const open = sideBySide ? !closed : opened;
  const steps = demoGuideSteps({
    events: events.data?.items,
    openedLaunchControl: useRemembered(workspaceId, "launch-control", false),
    tickedTask: useRemembered(workspaceId, "task-done", false),
    registered: useRemembered(PUBLIC, "registered", false),
    triaged: useRemembered(workspaceId, "triage", false),
    openedReport: useRemembered(workspaceId, "report", false),
  });
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);

  return (
    <aside
      aria-label="Demo guide"
      className="border-b bg-background px-4 py-4 sm:px-8 xl:col-start-2 xl:row-start-1 xl:border-b-0 xl:border-l xl:px-5 xl:py-6"
    >
      <details
        open={open}
        onToggle={(event) => {
          const nowOpen = event.currentTarget.open;
          if (sideBySide) {
            (nowOpen ? forget : remember)(workspaceId, "demo-guide-closed");
          } else {
            (nowOpen ? remember : forget)(workspaceId, "demo-guide-opened");
          }
        }}
        className="group"
      >
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-1 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 text-base font-bold">
            Try it in 2 minutes
          </span>
          <span className="figures text-sm text-muted-foreground">
            {done} of {steps.length}
          </span>
          <span
            aria-hidden="true"
            className="text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
          >
            ⌄
          </span>
        </summary>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {steps.length === ALL_STEPS
            ? "Five things that show what GoLiveBoard does. Each ticks itself when you have done it."
            : "The demo's event has ended, so the steps that need it are gone. Start the demo again to try them."}
        </p>
        <ol className="mt-3">
          {steps.map((step, index) => (
            <GuideStep key={step.id} step={step} number={index + 1} />
          ))}
        </ol>
        <StartAgain workspaceId={workspaceId} />
      </details>
      {/* Folded above the page (a phone), the next step stays one tap
          away (the first-use report, December 2026: the demo's event to
          prepare was below the fold, under the filters). */}
      {open || next === undefined ? null : (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <span>
            <span className="text-muted-foreground">Next: </span>
            {next.title}
          </span>
          <NextStepLink step={next} />
        </p>
      )}
    </aside>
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
    "h-auto min-h-9 py-1.5 whitespace-normal",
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
