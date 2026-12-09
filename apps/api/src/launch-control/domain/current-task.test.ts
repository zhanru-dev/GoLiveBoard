import type { Blocker, ReadinessCriterion } from "@goliveboard/contracts";
import { describe, expect, it } from "vitest";

import {
  type CurrentTaskInput,
  currentTask,
  STREAM_CHECK_STUCK_AFTER_MS,
} from "./current-task.js";
import type { ReadinessAssessment } from "./readiness.js";

const START = new Date("2026-12-10T14:00:00Z");
const END = new Date("2026-12-10T15:30:00Z");
const HOUR_MS = 60 * 60_000;

const EVIDENCE: Readonly<Record<ReadinessCriterion, string>> = {
  ACCESS_POLICY: "No access policy has been set.",
  STREAM_REACHABLE: "No stream URL has been set.",
  HOLDING_SLATE: "No holding slate has been uploaded.",
  CRITICAL_TASKS_DONE: "1 of 2 critical tasks are open.",
  ALL_TASKS_DONE: "",
  OWNER_AND_DESCRIPTION: "",
};

function readiness(
  blocking: readonly ReadinessCriterion[],
  score = 100,
): ReadinessAssessment {
  const blockers: Blocker[] = blocking.map((criterion) => ({
    criterion,
    evidence: EVIDENCE[criterion],
  }));
  return { ruleVersion: 1, score, criteria: [], blockers, nextActions: [] };
}

function input(changes: Partial<CurrentTaskInput>): CurrentTaskInput {
  return {
    status: "CONFIGURING",
    startsAt: START,
    endsAt: END,
    now: new Date(START.getTime() - 24 * HOUR_MS),
    canEdit: true,
    readiness: readiness([]),
    streamCheckPendingSince: null,
    streamCheckStale: false,
    ...changes,
  };
}

const ALL: readonly ReadinessCriterion[] = [
  "CRITICAL_TASKS_DONE",
  "HOLDING_SLATE",
  "STREAM_REACHABLE",
  "ACCESS_POLICY",
];

describe("currentTask", () => {
  it("hands a draft over to be prepared", () => {
    const { task, steps } = currentTask(
      input({ status: "DRAFT", readiness: readiness(ALL, 0) }),
    );

    expect(task.kind).toBe("START_CONFIGURING");
    expect(task.section).toBeNull();
    expect(steps.map(({ state }) => state)).toEqual([
      "TO_DO",
      "TO_DO",
      "TO_DO",
      "TO_DO",
      "TO_DO",
    ]);
  });

  it("clears blockers in a person's order, not in points order", () => {
    const { task, steps } = currentTask(
      input({ readiness: readiness(ALL, 0) }),
    );

    expect(task).toMatchObject({
      kind: "SET_ACCESS_POLICY",
      section: "ACCESS_POLICY",
      canAct: true,
    });
    expect(task.reason).toContain("No access policy has been set.");
    expect(steps.map(({ kind, state }) => `${kind}:${state}`)).toEqual([
      "SET_ACCESS_POLICY:CURRENT",
      "CONFIRM_STREAM:TO_DO",
      "UPLOAD_HOLDING_SLATE:TO_DO",
      "FINISH_CRITICAL_TASKS:TO_DO",
      "MARK_READY:TO_DO",
    ]);
  });

  it("moves to the next blocker once one is cleared", () => {
    const { task, steps } = currentTask(
      input({
        readiness: readiness(["CRITICAL_TASKS_DONE", "STREAM_REACHABLE"]),
      }),
    );

    expect(task).toMatchObject({ kind: "CONFIRM_STREAM", section: "STREAM" });
    expect(steps.map(({ state }) => state)).toEqual([
      "DONE",
      "CURRENT",
      "DONE",
      "TO_DO",
      "TO_DO",
    ]);
  });

  it("offers marking ready once nothing blocks it, and says what the points left mean", () => {
    const { task, steps } = currentTask(
      input({ readiness: readiness([], 90) }),
    );

    expect(task.kind).toBe("MARK_READY");
    expect(task.reason).toContain("10 points left are improvements");
    expect(steps.at(-1)?.state).toBe("CURRENT");
    expect(steps.slice(0, -1).every(({ state }) => state === "DONE")).toBe(
      true,
    );
  });

  it("says where each step is done, and that marking ready waits for the blockers", () => {
    const { steps } = currentTask(
      input({
        readiness: readiness(["CRITICAL_TASKS_DONE", "STREAM_REACHABLE"]),
      }),
    );

    expect(
      steps.map(({ kind, section }) => `${kind}:${String(section)}`),
    ).toEqual([
      "SET_ACCESS_POLICY:ACCESS_POLICY",
      "CONFIRM_STREAM:STREAM",
      "UPLOAD_HOLDING_SLATE:HOLDING_SLATE",
      "FINISH_CRITICAL_TASKS:RUNBOOK",
      "MARK_READY:null",
    ]);
    // The preparation steps can be opened in any order.
    expect(steps.slice(0, -1).every(({ needs }) => needs.length === 0)).toBe(
      true,
    );
    // In a person's order, not the blockers' order.
    expect(steps.at(-1)?.needs).toEqual([
      { kind: "CONFIRM_STREAM", title: "Confirm the video stream" },
      { kind: "FINISH_CRITICAL_TASKS", title: "Finish the critical checks" },
    ]);
  });

  it("has a draft prepared before anything else that marking ready needs", () => {
    const { steps } = currentTask(
      input({
        status: "DRAFT",
        readiness: readiness(["HOLDING_SLATE"], 90),
      }),
    );

    expect(steps.at(-1)?.needs.map(({ kind }) => kind)).toEqual([
      "START_CONFIGURING",
      "UPLOAD_HOLDING_SLATE",
    ]);
    expect(steps.at(-1)?.needs[0]?.title).toBe("Start preparing the event");
  });

  it("locks nothing once marking ready is open or done", () => {
    expect(
      currentTask(input({ readiness: readiness([], 90) })).steps.at(-1)?.needs,
    ).toEqual([]);
    // A ready event whose stream check went stale has still been marked ready.
    expect(
      currentTask(
        input({ status: "READY", readiness: readiness(["STREAM_REACHABLE"]) }),
      ).steps.at(-1)?.needs,
    ).toEqual([]);
  });

  it("sends a ready event back to the stream when its check has gone stale", () => {
    const { task, steps } = currentTask(
      input({ status: "READY", readiness: readiness(["STREAM_REACHABLE"]) }),
    );

    expect(task.kind).toBe("CONFIRM_STREAM");
    expect(task.reason).toMatch(/^Going live is refused until this is fixed\./);
    expect(steps.at(-1)?.state).toBe("DONE");
  });

  it("keeps a ready event days ahead waiting for its start when its check has only gone stale (the first-use report, December 2026)", () => {
    const early = new Date(START.getTime() - HOUR_MS - 1);
    const stale = input({
      status: "READY",
      now: early,
      readiness: readiness(["STREAM_REACHABLE"]),
      streamCheckStale: true,
    });

    const { task, steps } = currentTask(stale);

    expect(task.kind).toBe("WAIT_FOR_START");
    expect(task.reason).toMatch(/It does not go live by itself/);
    expect(steps.find(({ kind }) => kind === "CONFIRM_STREAM")?.state).toBe(
      "DONE",
    );
    // Once checks begin, or when the check failed, the stream comes first.
    expect(
      currentTask({ ...stale, now: new Date(START.getTime() - HOUR_MS) }).task
        .kind,
    ).toBe("CONFIRM_STREAM");
    expect(currentTask({ ...stale, streamCheckStale: false }).task.kind).toBe(
      "CONFIRM_STREAM",
    );
    // Only the stream's staleness is overlooked.
    expect(
      currentTask({
        ...stale,
        readiness: readiness(["STREAM_REACHABLE", "HOLDING_SLATE"]),
      }).task.kind,
    ).toBe("UPLOAD_HOLDING_SLATE");
  });

  it("says the stream is being checked while waiting for the start, once asked", () => {
    const now = new Date(START.getTime() - 24 * HOUR_MS);
    const { task } = currentTask(
      input({
        status: "READY",
        now,
        readiness: readiness(["STREAM_REACHABLE"]),
        streamCheckStale: true,
        streamCheckPendingSince: new Date(now.getTime() - 5_000),
      }),
    );

    expect(task).toMatchObject({
      kind: "WAIT_FOR_START",
      waiting: { what: "Checking the stream", stuck: false },
    });
  });

  it("asks for nothing while a ready event is more than an hour away", () => {
    const early = currentTask(
      input({ status: "READY", now: new Date(START.getTime() - HOUR_MS - 1) }),
    );
    const due = currentTask(
      input({ status: "READY", now: new Date(START.getTime() - HOUR_MS) }),
    );

    expect(early.task.kind).toBe("WAIT_FOR_START");
    expect(due.task.kind).toBe("GO_LIVE");
  });

  it("runs a live event from the operations room, and completes it at its end", () => {
    const during = currentTask(
      input({ status: "LIVE", now: new Date(END.getTime() - 1) }),
    );
    const after = currentTask(input({ status: "LIVE", now: END }));

    expect(during.task.kind).toBe("RUN_LIVE");
    expect(after.task.kind).toBe("COMPLETE_EVENT");
  });

  it("keeps the steps while the event is live, every one done", () => {
    const { steps } = currentTask(input({ status: "LIVE" }));

    expect(steps.map(({ kind, state }) => `${kind}:${state}`)).toEqual([
      "SET_ACCESS_POLICY:DONE",
      "CONFIRM_STREAM:DONE",
      "UPLOAD_HOLDING_SLATE:DONE",
      "FINISH_CRITICAL_TASKS:DONE",
      "MARK_READY:DONE",
    ]);
    expect(steps.every(({ needs }) => needs.length === 0)).toBe(true);
  });

  it("shows a live event's failing check as a step to do again", () => {
    const { steps } = currentTask(
      input({ status: "LIVE", readiness: readiness(["STREAM_REACHABLE"]) }),
    );

    expect(steps.map(({ state }) => state)).toEqual([
      "DONE",
      "TO_DO",
      "DONE",
      "DONE",
      "DONE",
    ]);
  });

  it.each(["COMPLETED", "ARCHIVED", "CANCELLED"] as const)(
    "has no steps once the event is %s",
    (status) => {
      expect(currentTask(input({ status })).steps).toEqual([]);
    },
  );

  it("leads to the report of a completed event, and asks nothing of a closed one", () => {
    expect(currentTask(input({ status: "COMPLETED" })).task.kind).toBe(
      "READ_REPORT",
    );
    expect(currentTask(input({ status: "ARCHIVED" })).task.kind).toBe(
      "NOTHING",
    );
    expect(currentTask(input({ status: "CANCELLED" })).task.kind).toBe(
      "NOTHING",
    );
  });

  it("tells someone who may not change the event that it is not theirs to do, but lets them look", () => {
    const preparing = currentTask(
      input({ canEdit: false, readiness: readiness(ALL, 0) }),
    );
    const live = currentTask(
      input({ status: "LIVE", canEdit: false, now: START }),
    );

    expect(preparing.task.canAct).toBe(false);
    expect(live.task).toMatchObject({ kind: "RUN_LIVE", canAct: true });
  });

  describe("while a stream check asked for is under way", () => {
    const now = new Date(START.getTime() - 24 * HOUR_MS);
    const streamTask = (
      pendingFor: number | null,
      blocking = ["STREAM_REACHABLE" as const],
    ) =>
      currentTask(
        input({
          now,
          readiness: readiness(blocking),
          streamCheckPendingSince:
            pendingFor === null ? null : new Date(now.getTime() - pendingFor),
        }),
      ).task;

    it("says the stream is being checked, and since when", () => {
      expect(streamTask(5_000).waiting).toEqual({
        what: "Checking the stream",
        since: new Date(now.getTime() - 5_000).toISOString(),
        stuck: false,
      });
      expect(streamTask(null).waiting).toBeNull();
    });

    it("says so when the check has taken far too long", () => {
      expect(streamTask(STREAM_CHECK_STUCK_AFTER_MS).waiting?.stuck).toBe(
        false,
      );
      expect(streamTask(STREAM_CHECK_STUCK_AFTER_MS + 1).waiting?.stuck).toBe(
        true,
      );
    });

    it("waits on nothing in any other task", () => {
      expect(streamTask(5_000, []).kind).toBe("MARK_READY");
      expect(streamTask(5_000, []).waiting).toBeNull();
    });
  });
});
