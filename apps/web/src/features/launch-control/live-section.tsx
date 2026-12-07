"use client";

import {
  ChatMessage,
  ChatPage,
  type EventDetail,
  type EventStatus,
  Question,
  QuestionList,
  type QuestionStatus,
  PollList,
} from "@goliveboard/contracts";
import { useMutation } from "@tanstack/react-query";
import { cn } from "cn";
import { type ReactNode, useId, useMemo, useState } from "react";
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
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, ApiError, refreshSession } from "@/lib/api";

import { ChatPanel } from "../live/chat-panel";
import { WrittenAnswer } from "../live/written-answer";
import { AnswerForm, canAnswerInWriting } from "./answer-form";
import { useChat, useLiveConnection, useQuestions } from "../live/use-live";
import { usePolls } from "../live/use-polls";
import { PollsPanel } from "./polls-panel";
import { Section } from "./section";
import { TriagePanel } from "./triage-panel";
import type { LaunchControl } from "./use-launch-control";

/** The statuses in which an event has chat and Q&A to show. */
const READABLE: readonly EventStatus[] = [
  "CONFIGURING",
  "READY",
  "LIVE",
  "COMPLETED",
];
const OPEN: readonly EventStatus[] = ["CONFIGURING", "READY", "LIVE"];

const STATUS_LABELS: Record<QuestionStatus, string> = {
  PENDING: "Waiting for approval",
  PUBLISHED: "Published",
  HIDDEN: "Hidden",
  ANSWERED: "Answered",
};

const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? (error.problem.detail ?? error.problem.title)
    : "Something went wrong.";

/**
 * Chat and Q&A moderation (FR-RN-3, FR-RN-5), and whether questions wait for
 * approval (FR-RN-4). Managers and Owners moderate; Analysts watch.
 */
export function LiveSection({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  return (
    <Section
      id="live-interaction"
      title="Chat and Q&A"
      description="What attendees say and ask on the watch page. Make questions wait for your approval, answer or hide them, and let AI group duplicates."
    >
      <PreModeration control={control} event={event} />
      {READABLE.includes(event.status) ? (
        <LiveRoom control={control} event={event} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Chat and questions open once the event is being configured.
        </p>
      )}
    </Section>
  );
}

/**
 * Chat, questions and polls as tabs beside the picture, in the operations
 * room (the owner's walkthrough, December 2026: while live they were at the
 * bottom of Launch Control, away from the stream). Managers and Owners
 * moderate; Analysts follow.
 */
export function LiveDesk({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  if (!READABLE.includes(event.status)) {
    return (
      <p className="text-sm text-muted-foreground">
        Chat and questions open once the event is being configured.
      </p>
    );
  }
  return <LiveRoom control={control} event={event} tabbed />;
}

interface DeskTab {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
  /** What the count counts, said after it, e.g. "open". */
  readonly countLabel?: string;
  readonly panel: ReactNode;
}

/**
 * Tabs (WAI-ARIA tabs pattern: the arrow keys move between them). Every
 * panel stays mounted, so a half-written answer or poll survives a switch.
 */
function DeskTabs({ tabs }: Readonly<{ tabs: readonly DeskTab[] }>) {
  const [selected, setSelected] = useState(tabs[0]?.id ?? "");
  const baseId = useId();
  const select = (index: number) => {
    const tab = tabs[(index + tabs.length) % tabs.length];
    if (tab !== undefined) {
      setSelected(tab.id);
      document.getElementById(`${baseId}-tab-${tab.id}`)?.focus();
    }
  };
  return (
    <div className="grid min-h-0 gap-3">
      <div
        role="tablist"
        aria-label="Chat, questions and polls"
        className="flex gap-1 border-b"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === selected}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={tab.id === selected ? 0 : -1}
            className={cn(
              "-mb-px min-h-11 border-b-2 px-3 text-sm font-medium",
              tab.id === selected
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              setSelected(tab.id);
            }}
            onKeyDown={(key) => {
              if (key.key === "ArrowRight") {
                key.preventDefault();
                select(index + 1);
              } else if (key.key === "ArrowLeft") {
                key.preventDefault();
                select(index - 1);
              }
            }}
          >
            {tab.label}
            {tab.count === undefined ? null : (
              <span className="figures ml-1.5 text-xs text-muted-foreground">
                {tab.count}
                {tab.countLabel === undefined ? "" : ` ${tab.countLabel}`}
              </span>
            )}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${baseId}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== selected}
          className="min-h-0"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}

function PreModeration({
  control,
  event,
}: Readonly<{ control: LaunchControl; event: EventDetail }>) {
  // Shown at once, put back if the change is refused.
  const [checked, setChecked] = useState(event.questionsPreModerated);
  const [stored, setStored] = useState(event.questionsPreModerated);
  if (stored !== event.questionsPreModerated) {
    setStored(event.questionsPreModerated);
    setChecked(event.questionsPreModerated);
  }
  const change = useMutation({
    mutationFn: (questionsPreModerated: boolean) =>
      api(`/events/${event.id}`, {
        method: "PATCH",
        body: { questionsPreModerated },
        ifMatch: event.version,
        workspaceId: control.workspaceId,
      }),
    onError: (error) => {
      setChecked(event.questionsPreModerated);
      toast.error(errorMessage(error));
    },
    onSettled: control.refresh,
  });
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        disabled={!control.canEdit || change.isPending}
        onChange={(input) => {
          setChecked(input.target.checked);
          change.mutate(input.target.checked);
        }}
      />
      Questions wait for approval before attendees see them
    </label>
  );
}

function LiveRoom({
  control,
  event,
  tabbed = false,
}: Readonly<{
  control: LaunchControl;
  event: EventDetail;
  /** As tabs, for the operations room; one below the other otherwise. */
  tabbed?: boolean;
}>) {
  const { workspaceId, canEdit } = control;
  const { connection, state, joined } = useLiveConnection(event.slug, {
    refreshSession,
  });
  const sources = useMemo(
    () => ({
      chat: {
        history: () =>
          api(`/events/${event.id}/chat/messages`, {
            schema: ChatPage,
            workspaceId,
          }),
      },
      questions: {
        list: () =>
          api(`/events/${event.id}/questions`, {
            schema: QuestionList,
            workspaceId,
          }),
      },
    }),
    [event.id, workspaceId],
  );
  const chat = useChat(connection, event.slug, sources.chat);
  const polls = usePolls(connection, joined, event.status, () =>
    api(`/events/${event.id}/polls`, { schema: PollList, workspaceId }),
  );
  const qa = useQuestions(connection, sources.questions);
  const [deleting, setDeleting] = useState<ChatMessage>();
  const [answering, setAnswering] = useState<string>();

  const moderate = useMutation({
    mutationFn: ({
      question,
      change,
    }: {
      question: Question;
      change: Action["change"];
    }) =>
      api(`/questions/${question.id}`, {
        method: "PATCH",
        body: change,
        ifMatch: question.version,
        schema: Question,
        workspaceId,
      }),
    onSuccess: qa.merge,
    onError: (error) => {
      toast.error(
        error instanceof ApiError && error.problem.status === 412
          ? "Someone changed this question meanwhile; it now shows their change."
          : errorMessage(error),
      );
    },
  });
  const remove = useMutation({
    mutationFn: (message: ChatMessage) =>
      api(`/events/${event.id}/chat/messages/${message.id}`, {
        method: "DELETE",
        schema: ChatMessage,
        workspaceId,
      }),
    onSuccess: () => toast.success("Message deleted"),
    onError: (error) => toast.error(errorMessage(error)),
  });

  const open = OPEN.includes(event.status);
  const reconnectingNote =
    state === "reconnecting" ? (
      <p role="status" className="text-sm text-muted-foreground">
        Reconnecting…
      </p>
    ) : null;
  const triagePanel =
    canEdit && open ? (
      <TriagePanel
        eventId={event.id}
        workspaceId={workspaceId}
        questions={qa.questions}
      />
    ) : null;
  const pollsPanel = (
    <PollsPanel
      eventId={event.id}
      workspaceId={workspaceId}
      polls={polls.polls}
      canEdit={canEdit}
      open={open}
      onChange={polls.merge}
      onDeleted={polls.forget}
    />
  );
  const questionsList = (
    <div className="grid gap-3">
      {tabbed ? null : <h3 className="font-medium">Questions</h3>}
      {qa.questions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No questions yet.</p>
      ) : (
        <ol className="grid gap-2" aria-label="Questions to moderate">
          {qa.questions.map((question) => (
            <li
              key={question.id}
              className="grid gap-2 rounded-lg border p-3 text-sm"
            >
              <p className="whitespace-pre-wrap">{question.body}</p>
              {question.answer === null ? null : (
                <WrittenAnswer answer={question.answer} />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {STATUS_LABELS[question.status]}
                </Badge>
                {question.pinSlot === null ? null : (
                  <Badge variant="outline">Pinned</Badge>
                )}
                {question.mergedIntoId === null ? null : (
                  <Badge variant="outline">
                    Merged into “
                    {qa.questions.find(({ id }) => id === question.mergedIntoId)
                      ?.body ?? "another question"}
                    ”
                  </Badge>
                )}
                <span className="text-muted-foreground">
                  {question.author.name} · {question.voteCount}{" "}
                  {question.voteCount === 1 ? "vote" : "votes"}
                </span>
              </div>
              {canEdit && answering === question.id ? (
                <AnswerForm
                  question={question}
                  pending={moderate.isPending}
                  onCancel={() => {
                    setAnswering(undefined);
                  }}
                  onSave={(answer) => {
                    moderate.mutate(
                      { question, change: { answer } },
                      {
                        onSuccess: () => {
                          setAnswering(undefined);
                        },
                      },
                    );
                  }}
                />
              ) : null}
              {canEdit && answering !== question.id ? (
                <div className="flex flex-wrap gap-1">
                  {canAnswerInWriting(question) ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`${question.answer === null ? "Answer in writing" : "Edit answer"}: ${question.body}`}
                      onClick={() => {
                        setAnswering(question.id);
                      }}
                    >
                      {question.answer === null
                        ? "Answer in writing"
                        : "Edit answer"}
                    </Button>
                  ) : null}
                  {actionsFor(question).map((action) => (
                    <Button
                      key={action.label}
                      variant="outline"
                      size="sm"
                      disabled={moderate.isPending}
                      aria-label={`${action.label}: ${question.body}`}
                      onClick={() => {
                        moderate.mutate({ question, change: action.change });
                      }}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
  const chatPanel = (
    <ChatPanel
      messages={chat.messages}
      pending={chat.pending}
      onSend={chat.send}
      onRetry={chat.retry}
      onDelete={canEdit ? setDeleting : undefined}
      disabledReason={chatClosedReason(canEdit, open)}
      titled={!tabbed}
    />
  );
  const deleteDialog = (
    <AlertDialog
      open={deleting !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setDeleting(undefined);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete {deleting?.author.name ?? "this"}&apos;s message?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Its text disappears for everyone; a note that a moderator removed it
            stays in its place. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              if (deleting !== undefined) {
                remove.mutate(deleting);
              }
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  if (!tabbed) {
    return (
      <div className="grid gap-6">
        {reconnectingNote}
        {triagePanel}
        {pollsPanel}
        {questionsList}
        {chatPanel}
        {deleteDialog}
      </div>
    );
  }
  const openQuestions = qa.questions.filter(
    ({ status, mergedIntoId }) =>
      mergedIntoId === null && (status === "PENDING" || status === "PUBLISHED"),
  ).length;
  return (
    <div className="grid min-h-0 gap-3">
      {reconnectingNote}
      <DeskTabs
        tabs={[
          {
            id: "chat",
            label: "Chat",
            count: chat.messages.length,
            panel: chatPanel,
          },
          {
            id: "questions",
            label: "Q&A",
            count: openQuestions,
            countLabel: "open",
            panel: (
              <div className="grid gap-4">
                <PreModeration control={control} event={event} />
                {triagePanel}
                {questionsList}
              </div>
            ),
          },
          { id: "polls", label: "Polls", panel: pollsPanel },
        ]}
      />
      {deleteDialog}
    </div>
  );
}

/** Why staff cannot write in the chat now; undefined when they can. */
function chatClosedReason(canEdit: boolean, open: boolean) {
  if (!canEdit) {
    return "Analysts follow the chat; Managers and Owners write in it.";
  }
  return open ? undefined : "The event has ended.";
}

interface Action {
  readonly label: string;
  readonly change: {
    status?: QuestionStatus;
    pinned?: boolean;
    answer?: string | null;
  };
}

/** What a moderator can do with a question, as the API allows it. */
export function actionsFor(question: Question): Action[] {
  // Merged into another (AI triage): nothing more to do with it here.
  if (question.mergedIntoId !== null) {
    return [];
  }
  const pin: Action[] =
    question.pinSlot === null
      ? [{ label: "Pin", change: { pinned: true } }]
      : [{ label: "Unpin", change: { pinned: false } }];
  switch (question.status) {
    case "PENDING":
      return [
        { label: "Approve", change: { status: "PUBLISHED" } },
        { label: "Hide", change: { status: "HIDDEN" } },
      ];
    case "PUBLISHED":
      return [
        { label: "Mark answered", change: { status: "ANSWERED" } },
        ...pin,
        { label: "Hide", change: { status: "HIDDEN" } },
      ];
    case "ANSWERED":
      return [{ label: "Reopen", change: { status: "PUBLISHED" } }, ...pin];
    case "HIDDEN":
      return [{ label: "Publish", change: { status: "PUBLISHED" } }];
    default:
      return question.status satisfies never;
  }
}
