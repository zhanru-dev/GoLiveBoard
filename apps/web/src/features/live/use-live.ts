"use client";

import type {
  ChatMessage,
  ChatPage,
  ChatSendAck,
  EventStatusChanged,
  PublicEventStatus,
  Question,
  QuestionList,
  QuestionsEvent,
  RealtimeChannel,
} from "@goliveboard/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  type ConnectionState,
  RealtimeConnection,
} from "./realtime-connection";
import { realtimeFailureReporter } from "@/lib/browser-telemetry";

/**
 * The page's connection to one event. It lives as long as the component
 * that holds it; `status`, `onHold` (FR-RN-9), `onBackup` (FR-ST-5) and
 * `streamKey` (the stream attendees are given) follow `event.status`.
 */
export function useLiveConnection(
  slug: string,
  options: {
    readonly initialStatus?: PublicEventStatus;
    readonly initialOnHold?: boolean;
    readonly initialOnBackup?: boolean;
    readonly refreshSession?: () => Promise<boolean>;
  } = {},
) {
  const [connection, setConnection] = useState<RealtimeConnection>();
  const [state, setState] = useState<ConnectionState>("connecting");
  const [status, setStatus] = useState(options.initialStatus);
  const [onHold, setOnHold] = useState(options.initialOnHold);
  const [onBackup, setOnBackup] = useState(options.initialOnBackup);
  // Names the stream attendees are given; undefined until told.
  const [streamKey, setStreamKey] = useState<string | null>();
  const [joined, setJoined] = useState<ReadonlySet<RealtimeChannel>>(new Set());
  const refreshSession = useRef(options.refreshSession);

  useEffect(() => {
    const created = new RealtimeConnection({
      slug,
      onState: setState,
      // One page view: this connection lives as long as the watch page.
      onFailure: realtimeFailureReporter(),
      onStatus: (event: EventStatusChanged) => {
        setStatus(event.status);
        setOnHold(event.onHold);
        // An older API says nothing of it: nothing changed then.
        if (event.onBackup !== undefined) {
          setOnBackup(event.onBackup);
        }
        if (event.streamKey !== undefined) {
          setStreamKey(event.streamKey);
        }
      },
      onJoined: (channel) => {
        setJoined((current) => new Set(current).add(channel));
      },
      refreshSession: refreshSession.current,
    });
    created.connect();
    setConnection(created);
    return () => {
      created.close();
    };
  }, [slug]);

  return { connection, state, status, onHold, onBackup, streamKey, joined };
}

/** What chat needs from the API, for attendees or for staff. */
export interface ChatSource {
  readonly history: () => Promise<ChatPage>;
}

/** A message this browser sent that the server has not stored yet. */
export interface PendingMessage {
  readonly clientMessageId: string;
  readonly body: string;
  readonly failed: boolean;
}

/**
 * The newest messages kept in memory: enough for a reader who scrolled up
 * for a while in a busy chat, and bounded for a long event (the owner,
 * December 2026: at 20 messages a second an hour is 72,000).
 */
export const KEEP_MESSAGES = 2_000;

/** The chat as kept: the newest messages by ID, and how many were let go. */
export interface ChatStore {
  readonly messages: ReadonlyMap<string, ChatMessage>;
  readonly dropped: number;
}

/**
 * The store with a new or changed message: past {@link KEEP_MESSAGES} the
 * oldest goes. A change to a message already let go (a moderator deleting
 * an old one) is not shown: it would come back at the top of the log.
 */
export function withMessage(
  store: ChatStore,
  message: ChatMessage,
  keep = KEEP_MESSAGES,
): ChatStore {
  const known = store.messages.has(message.id);
  if (!known && store.dropped > 0) {
    let oldest = Infinity;
    for (const each of store.messages.values()) {
      oldest = Math.min(oldest, each.sequence);
    }
    if (message.sequence < oldest) {
      return store;
    }
  }
  const messages = new Map(store.messages).set(message.id, message);
  if (messages.size <= keep) {
    return { messages, dropped: store.dropped };
  }
  let oldestId: string | undefined;
  let oldest = Infinity;
  for (const [id, each] of messages) {
    if (each.sequence < oldest) {
      oldest = each.sequence;
      oldestId = id;
    }
  }
  if (oldestId !== undefined) {
    messages.delete(oldestId);
  }
  return { messages, dropped: store.dropped + 1 };
}

/**
 * Live chat (FR-RN-2): the messages in order, each once, and sending with
 * retries that never duplicate (the same client message ID every time).
 */
export function useChat(
  connection: RealtimeConnection | undefined,
  slug: string,
  source: ChatSource,
) {
  const [store, setStore] = useState<ChatStore>({
    messages: new Map(),
    dropped: 0,
  });
  const [pending, setPending] = useState<readonly PendingMessage[]>([]);
  const pendingRef = useRef(pending);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  const sourceRef = useRef(source);

  const upsert = useCallback((message: ChatMessage) => {
    setStore((current) => withMessage(current, message));
  }, []);

  useEffect(() => {
    if (connection === undefined) {
      return;
    }
    void connection.follow({
      channel: "CHAT",
      loadSnapshot: async () => {
        const page = await sourceRef.current.history();
        setStore(
          page.items.reduce<ChatStore>(
            (kept, item) => withMessage(kept, item),
            {
              messages: new Map<string, ChatMessage>(),
              dropped: 0,
            },
          ),
        );
        return page.latestSequence;
      },
      apply: (event) => {
        upsert(event.message);
      },
    });
  }, [connection, upsert]);

  const deliver = useCallback(
    async (message: PendingMessage) => {
      if (connection === undefined) {
        return;
      }
      let ack: ChatSendAck | undefined;
      try {
        ack = await connection.request<ChatSendAck>("chat.send", {
          slug,
          clientMessageId: message.clientMessageId,
          body: message.body,
        });
      } catch {
        ack = undefined;
      }
      if (ack?.ok === true) {
        upsert(ack.message);
        setPending((current) =>
          current.filter(
            ({ clientMessageId }) =>
              clientMessageId !== message.clientMessageId,
          ),
        );
        return;
      }
      setPending((current) =>
        current.map((each) =>
          each.clientMessageId === message.clientMessageId
            ? { ...each, failed: true }
            : each,
        ),
      );
    },
    [connection, slug, upsert],
  );

  // After a reconnect, what was not acknowledged goes again: the server
  // returns the stored message if the first try did arrive.
  useEffect(
    () =>
      connection?.onConnect(() => {
        for (const message of pendingRef.current) {
          void deliver(message);
        }
      }),
    [connection, deliver],
  );

  const send = useCallback(
    (body: string) => {
      const message = {
        clientMessageId: crypto.randomUUID(),
        body,
        failed: false,
      };
      setPending((current) => [...current, message]);
      void deliver(message);
    },
    [deliver],
  );

  const retry = useCallback(
    (clientMessageId: string) => {
      const message = pendingRef.current.find(
        (each) => each.clientMessageId === clientMessageId,
      );
      if (message !== undefined) {
        setPending((current) =>
          current.map((each) =>
            each.clientMessageId === clientMessageId
              ? { ...each, failed: false }
              : each,
          ),
        );
        void deliver(message);
      }
    },
    [deliver],
  );

  const ordered = useMemo(
    () => [...store.messages.values()].sort((a, b) => a.sequence - b.sequence),
    [store],
  );
  return {
    messages: ordered,
    /** Every message this page has had, also those let go. */
    count: store.messages.size + store.dropped,
    pending,
    send,
    retry,
  };
}

/** What Q&A needs from the API, for attendees or for staff. */
export interface QuestionsSource {
  readonly list: () => Promise<QuestionList>;
}

/**
 * Applies one Q&A event: a question replaces the stored one but keeps what
 * only this viewer knows (mine, votedByMe); WITHDRAWN removes it.
 */
export function applyQuestionsEvent(
  current: ReadonlyMap<string, Question>,
  event: QuestionsEvent,
): Map<string, Question> {
  const next = new Map(current);
  if (event.kind === "WITHDRAWN") {
    if (event.questionId !== undefined) {
      next.delete(event.questionId);
    }
    return next;
  }
  const before = current.get(event.question.id);
  next.set(event.question.id, {
    ...event.question,
    mine: before?.mine ?? false,
    votedByMe: before?.votedByMe ?? false,
  });
  return next;
}

/**
 * Pinned first (by slot), then by votes, then oldest first; questions
 * merged into others last.
 */
export function orderQuestions(questions: Iterable<Question>): Question[] {
  return [...questions].sort(
    (a, b) =>
      Number(a.mergedIntoId !== null) - Number(b.mergedIntoId !== null) ||
      (a.pinSlot ?? 4) - (b.pinSlot ?? 4) ||
      b.voteCount - a.voteCount ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

/** Q&A (FR-RN-4, FR-RN-5), as this viewer may see it. */
export function useQuestions(
  connection: RealtimeConnection | undefined,
  source: QuestionsSource,
) {
  const [questions, setQuestions] = useState<ReadonlyMap<string, Question>>(
    new Map(),
  );
  const sourceRef = useRef(source);

  useEffect(() => {
    if (connection === undefined) {
      return;
    }
    void connection.follow({
      channel: "QUESTIONS",
      loadSnapshot: async () => {
        const list = await sourceRef.current.list();
        setQuestions(new Map(list.items.map((item) => [item.id, item])));
        return list.latestSequence;
      },
      apply: (event) => {
        setQuestions((current) => applyQuestionsEvent(current, event));
      },
    });
  }, [connection]);

  /** Takes a question the API returned to this viewer (asked, voted). */
  const merge = useCallback((question: Question) => {
    setQuestions((current) => {
      const before = current.get(question.id);
      return new Map(current).set(question.id, {
        ...before,
        ...question,
        mine: question.mine ?? before?.mine ?? false,
        votedByMe: question.votedByMe ?? before?.votedByMe ?? false,
      });
    });
  }, []);

  const ordered = useMemo(
    () => orderQuestions(questions.values()),
    [questions],
  );
  return { questions: ordered, merge };
}
