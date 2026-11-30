import type { Poll } from "@goliveboard/contracts";

import type { Prisma } from "../generated/prisma/client.js";

/** What a poll is read with, to show it. */
export const POLL_SELECT = {
  id: true,
  eventId: true,
  question: true,
  status: true,
  version: true,
  openedAt: true,
  closedAt: true,
  createdAt: true,
  options: {
    select: { id: true, label: true, voteCount: true },
    orderBy: { position: "asc" },
  },
} as const satisfies Prisma.PollSelect;

export type PollRow = Prisma.PollGetPayload<{ select: typeof POLL_SELECT }>;

/**
 * A poll as everyone who may see it sees it; `myOptionId` for an attendee.
 *
 * Its version is the row's (bumped by edits, opening and closing) plus the
 * votes: votes only add while the poll is open, and closing waits for every
 * vote in progress, so it still only increases, and a vote need not write
 * the poll's row, which 500 votes at once would queue on
 * (docs/load-tests/2026-11-30-polls-local.md). A draft has no votes, so
 * its version is the row's, which If-Match compares.
 */
export function toPoll(row: PollRow, myOptionId?: string | null): Poll {
  const options = row.options.map((option) => ({
    id: option.id,
    label: option.label,
    votes: option.voteCount,
  }));
  const totalVotes = options.reduce((sum, option) => sum + option.votes, 0);
  return {
    id: row.id,
    question: row.question,
    status: row.status,
    options,
    totalVotes,
    version: row.version + totalVotes,
    openedAt: row.openedAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    ...(myOptionId === undefined ? {} : { myOptionId }),
  };
}
