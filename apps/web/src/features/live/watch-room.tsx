"use client";

import type {
  ChatPage,
  Poll,
  PollList,
  PublicEventStatus,
  Question,
  QuestionList,
  WatchInfo,
} from "@goliveboard/contracts";
import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { requestPublic } from "@/lib/public-api";

import { PublicNotice } from "../public/public-ui";
import { ChatPanel } from "./chat-panel";
import { Player } from "./player";
import { PollCard } from "./poll-card";
import { QuestionsPanel } from "./questions-panel";
import type { ConnectionState } from "./realtime-connection";
import { useChat, useLiveConnection, useQuestions } from "./use-live";
import { usePolls } from "./use-polls";
import { ErrorBoundary } from "@/components/error-boundary";
import { Logo } from "@/components/logo";
import { PanelTabs } from "@/components/panel-tabs";
import { useFitToScreen } from "@/lib/use-fit-to-screen";

/** FR-RN-7: attendees say they are watching every 30 seconds. */
export const HEARTBEAT_MS = 30_000;

async function load<T>(path: string): Promise<T> {
  const response = await requestPublic<T>("GET", path);
  if (!response.ok) {
    throw new Error(response.message);
  }
  return response.body;
}

/** Beside the title: where the event is, as it changes. */
const STATUS_WORDS: Readonly<Record<PublicEventStatus, string>> = {
  UPCOMING: "Not started",
  LIVE: "Live",
  ENDED: "Ended",
  CANCELLED: "Cancelled",
};

const STATE_NOTES: Partial<Record<ConnectionState, string>> = {
  reconnecting: "Reconnecting… Messages sent meanwhile go out once it is back.",
  "signed-out": "You have been signed out of this event.",
  refused: "You no longer have access to this event.",
};

/**
 * The attendee's watch page (FR-RN-1): the title and where the event is,
 * the stream or slate, chat and Q&A.
 */
export function WatchRoom({ info }: Readonly<{ info: WatchInfo }>) {
  const { slug } = info;
  const router = useRouter();
  const panel = useRef<HTMLElement>(null);
  const panelHeight = useFitToScreen(panel);
  const { connection, state, status, onHold, onBackup, streamKey, joined } =
    useLiveConnection(slug, {
      initialStatus: info.status,
      initialOnHold: info.onHold,
      initialOnBackup: info.onBackup,
    });
  const current = status ?? info.status;
  // On hold (FR-RN-9), the picture goes at once, before the page reloads.
  const held = onHold ?? info.onHold;
  const sources = useMemo(
    () => ({
      chat: {
        history: () => load<ChatPage>(`/public/events/${slug}/chat/messages`),
      },
      questions: {
        list: () => load<QuestionList>(`/public/events/${slug}/questions`),
      },
    }),
    [slug],
  );
  const chat = useChat(connection, slug, sources.chat);
  const qa = useQuestions(connection, sources.questions);
  const [questionError, setQuestionError] = useState<string>();
  const polls = usePolls(connection, joined, current, () =>
    load<PollList>(`/public/events/${slug}/polls`),
  );
  const [pollError, setPollError] = useState<string>();

  async function answer(poll: Poll, optionId: string): Promise<boolean> {
    setPollError(undefined);
    const response = await requestPublic<Poll>(
      "PUT",
      `/public/events/${slug}/polls/${poll.id}/vote`,
      { body: { optionId } },
    );
    if (response.ok) {
      polls.merge(response.body);
      return true;
    }
    setPollError(response.message);
    if (response.code === "POLL_ALREADY_VOTED") {
      // Answered elsewhere (another tab): show the answer given.
      polls.reload();
    }
    return false;
  }

  // The stream's address comes with the page: reload it when the event
  // goes live, or the holding slate comes down, without the attendee doing
  // anything.
  useEffect(() => {
    if (
      (status !== undefined && status !== info.status) ||
      (onHold !== undefined && onHold !== info.onHold) ||
      // FR-ST-5: moved to the backup stream or back: the page brings the
      // other stream's address.
      (onBackup !== undefined && onBackup !== info.onBackup) ||
      // A stream changed while live: the page brings its address.
      (streamKey !== undefined && streamKey !== info.streamKey)
    ) {
      router.refresh();
    }
  }, [
    status,
    onHold,
    onBackup,
    streamKey,
    info.status,
    info.onHold,
    info.onBackup,
    info.streamKey,
    router,
  ]);

  // Refused: the event may have changed before this page joined it (and
  // so before it could hear about the change). The server decides what the
  // page becomes; an attendee it no longer admits goes back to the event
  // page, which says why.
  useEffect(() => {
    if (state === "refused") {
      router.refresh();
    }
  }, [state, router]);

  useEffect(() => {
    if (connection === undefined || current !== "LIVE") {
      return;
    }
    const beat = () => {
      if (document.visibilityState === "visible") {
        connection.request("watch.heartbeat", { slug }).catch(() => undefined);
      }
    };
    beat();
    const timer = setInterval(beat, HEARTBEAT_MS);
    return () => {
      clearInterval(timer);
    };
  }, [connection, current, slug]);

  async function ask(body: string): Promise<boolean> {
    setQuestionError(undefined);
    const response = await requestPublic<Question>(
      "POST",
      `/public/events/${slug}/questions`,
      { body: { body }, headers: { "Idempotency-Key": crypto.randomUUID() } },
    );
    if (!response.ok) {
      setQuestionError(response.message);
      return false;
    }
    qa.merge(response.body);
    return true;
  }

  async function vote(question: Question) {
    setQuestionError(undefined);
    const response = await requestPublic<Question>(
      question.votedByMe === true ? "DELETE" : "PUT",
      `/public/events/${slug}/questions/${question.id}/vote`,
    );
    if (response.ok) {
      qa.merge(response.body);
    } else {
      setQuestionError(response.message);
    }
  }

  const open = current === "UPCOMING" || current === "LIVE";
  let closedReason: string | undefined;
  if (current === "ENDED") {
    closedReason = "The event has ended: chat and questions are read-only.";
  } else if (current === "CANCELLED") {
    closedReason = "The event has been cancelled.";
  }
  const note = STATE_NOTES[state];
  return (
    // The design package's watch page: a dark room the whole width, with
    // its own bar (the public layout's header and margins step aside for
    // `data-room`).
    <div className="ink min-h-dvh bg-background text-foreground" data-room="">
      <header className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-b px-6 py-3 max-[560px]:px-3">
        <Link
          href="/"
          className="flex items-center gap-2 font-bold tracking-tight"
        >
          <Logo className="size-7 bg-card ring-1 ring-border" />
          <span className="max-[560px]:sr-only">GoLiveBoard</span>
        </Link>
        <a
          href={`/e/${slug}`}
          className="text-[13px] text-primary underline-offset-4 hover:underline"
        >
          Event information
        </a>
        <p
          className={cn(
            "ml-auto inline-flex items-center gap-1.5 rounded-[5px] px-2 py-[3px] text-[11px] font-bold",
            current === "LIVE"
              ? "bg-danger-soft text-danger"
              : "bg-secondary text-muted-foreground",
          )}
        >
          {current === "LIVE" ? (
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-danger"
            />
          ) : null}
          <span className="sr-only">Event status: </span>
          {STATUS_WORDS[current]}
        </p>
      </header>
      <div className="mx-auto grid w-full max-w-[1500px] gap-4 px-6 py-6 max-[560px]:px-3">
        <h1 className="type-h1 break-words">{info.title}</h1>
        {note === undefined ? null : (
          <PublicNotice role={state === "reconnecting" ? "status" : "alert"}>
            <p>{note}</p>
            {state === "reconnecting" ? null : (
              <p>
                <a href={`/e/${slug}`}>Back to the event page</a>
              </p>
            )}
          </PublicNotice>
        )}
        {/* "Live" here is about chat: once the event is over, it would read
          as the event's (the first-use report, December 2026). */}
        {open ? (
          <p role="status" className="text-xs text-muted-foreground">
            {joined.has("CHAT") &&
            joined.has("QUESTIONS") &&
            state === "connected"
              ? "Live: chat and questions update as they happen."
              : "Connecting…"}
          </p>
        ) : null}
        {/* On a wide screen chat and questions sit beside the picture, so
          attendees take part without scrolling away from it; on a phone
          they follow it (the owner's walkthrough, December 2026). */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div className="grid min-w-0 gap-6">
            {/* The video, the chat and the questions fail on their own: a
              broken chat leaves the stream playing (error-boundary.tsx). */}
            <ErrorBoundary what="the video">
              <div className="overflow-hidden rounded-lg border bg-card">
                <Player
                  status={current}
                  onHold={current === "LIVE" && held}
                  streamUrl={
                    current === "LIVE" && !held ? info.streamUrl : null
                  }
                  liveSince={info.liveSince}
                  slate={info.slate}
                  title={info.title}
                />
              </div>
            </ErrorBoundary>
            <ErrorBoundary what="the poll">
              <PollCard
                polls={polls.polls}
                onAnswer={answer}
                error={pollError}
              />
            </ErrorBoundary>
          </div>
          <aside
            ref={panel}
            // On a wide screen, from where it starts to the screen's bottom,
            // so the message box is always on screen.
            style={
              panelHeight === undefined ? undefined : { height: panelHeight }
            }
            aria-label="Chat and questions"
            className="flex h-[min(36rem,80dvh)] min-w-0 flex-col gap-3 rounded-lg border bg-card p-4 lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)]"
          >
            <PanelTabs
              label="Chat and questions"
              tabs={[
                {
                  id: "chat",
                  label: "Chat",
                  count: chat.count,
                  layout: "fill",
                  panel: (
                    <ErrorBoundary what="the chat">
                      <ChatPanel
                        fill
                        messages={chat.messages}
                        pending={chat.pending}
                        onSend={chat.send}
                        onRetry={chat.retry}
                        disabledReason={closedReason}
                        titled={false}
                      />
                    </ErrorBoundary>
                  ),
                },
                {
                  id: "questions",
                  label: "Q&A",
                  count: qa.questions.length,
                  layout: "fill",
                  panel: (
                    <ErrorBoundary what="the questions">
                      <QuestionsPanel
                        fill
                        questions={qa.questions}
                        onAsk={ask}
                        onVote={(question) => void vote(question)}
                        disabledReason={closedReason}
                        error={questionError}
                        titled={false}
                      />
                    </ErrorBoundary>
                  ),
                },
              ]}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
