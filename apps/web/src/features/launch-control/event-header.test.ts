import type { CurrentTask, CurrentTaskKind } from "@goliveboard/contracts";
import { describe, expect, it } from "vitest";

import { otherMoves } from "./event-header";

function task(kind: CurrentTaskKind): CurrentTask {
  return {
    kind,
    title: "",
    reason: "",
    outcome: "",
    canAct: true,
    section: null,
    waiting: null,
  };
}

const labels = (moves: ReturnType<typeof otherMoves>) =>
  moves.map(({ label, confirm }) =>
    confirm === undefined ? label : `${label} (confirmed)`,
  );

describe("otherMoves", () => {
  it("never offers marking ready while blockers are left", () => {
    expect(
      labels(
        otherMoves(
          {
            status: "CONFIGURING",
            allowedTransitions: ["READY", "DRAFT", "CANCELLED"],
          },
          task("CONFIRM_STREAM"),
        ),
      ),
    ).toEqual(["Back to draft", "Cancel event (confirmed)"]);
  });

  it("leaves the task's own move to the card", () => {
    expect(
      labels(
        otherMoves(
          { status: "DRAFT", allowedTransitions: ["CONFIGURING", "CANCELLED"] },
          task("START_CONFIGURING"),
        ),
      ),
    ).toEqual(["Cancel event (confirmed)"]);
  });

  it("offers no step forward while the task is still loading", () => {
    expect(
      labels(
        otherMoves(
          { status: "DRAFT", allowedTransitions: ["CONFIGURING", "CANCELLED"] },
          undefined,
        ),
      ),
    ).toEqual(["Cancel event (confirmed)"]);
  });

  it("offers going live early, confirmed, only while the task is to wait", () => {
    const ready = {
      status: "READY" as const,
      allowedTransitions: ["LIVE", "CONFIGURING", "CANCELLED"] as const,
    };
    const ofReady = (kind: CurrentTaskKind) =>
      labels(
        otherMoves(
          { ...ready, allowedTransitions: [...ready.allowedTransitions] },
          task(kind),
        ),
      );

    expect(ofReady("WAIT_FOR_START")).toEqual([
      "Go live early (confirmed)",
      "Back to configuring",
      "Cancel event (confirmed)",
    ]);
    // The card offers it.
    expect(ofReady("GO_LIVE")).toEqual([
      "Back to configuring",
      "Cancel event (confirmed)",
    ]);
    // A blocker came back: going live would be refused.
    expect(ofReady("CONFIRM_STREAM")).toEqual([
      "Back to configuring",
      "Cancel event (confirmed)",
    ]);
  });

  it("offers completing a live event early, confirmed, before its end", () => {
    const live = {
      status: "LIVE" as const,
      allowedTransitions: ["COMPLETED" as const],
    };

    expect(labels(otherMoves(live, task("RUN_LIVE")))).toEqual([
      "Complete event early (confirmed)",
    ]);
    expect(labels(otherMoves(live, task("COMPLETE_EVENT")))).toEqual([]);
    expect(labels(otherMoves(live, undefined))).toEqual([]);
  });

  it("confirms archiving", () => {
    expect(
      labels(
        otherMoves(
          { status: "COMPLETED", allowedTransitions: ["ARCHIVED"] },
          task("READ_REPORT"),
        ),
      ),
    ).toEqual(["Archive (confirmed)"]);
  });
});
