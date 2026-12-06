import { describe, expect, it } from "vitest";

import { routeOutboxMessage } from "./outbox-routes.js";

const id = "0193f2a4-7c1e-7b2a-9d1f-3e5c7a9b1d2f";
const eventId = "0193f2a4-0000-7b2a-9d1f-3e5c7a9b1d2f";

describe("routeOutboxMessage", () => {
  it("turns a check request into a check job keyed by the message", () => {
    expect(
      routeOutboxMessage({
        id,
        type: "stream.check_requested",
        payload: { eventId, requestedAt: "2026-12-01T17:00:00.000Z" },
      }),
    ).toEqual({
      queue: "stream-checks",
      name: "check",
      data: { eventId, slot: "2026-12-01T17:00:00.000Z" },
      jobId: `outbox-${id}`,
    });
  });

  it("turns a message left by an earlier build into the job that records its purges", () => {
    expect(
      routeOutboxMessage({
        id,
        type: "demo.events_deleted",
        payload: { eventIds: [eventId] },
      }),
    ).toEqual({
      queue: "maintenance",
      name: "demo-purge-files",
      data: { eventIds: [eventId] },
      jobId: `outbox-${id}`,
    });
  });

  it("turns a visitor's request to start the demo again into a reset job that carries when it was made", () => {
    const requestedAt = "2026-12-06T18:00:00.000Z";
    expect(
      routeOutboxMessage({
        id,
        type: "demo.reset_requested",
        payload: { requestedAt },
      }),
    ).toEqual({
      queue: "maintenance",
      name: "demo-reset",
      data: { requestedAt },
      jobId: `outbox-${id}`,
    });
  });

  it.each(["event.transitioned", "attendee.verified"])(
    "turns %s into a webhook fan-out keyed by the message",
    (type) => {
      expect(routeOutboxMessage({ id, type, payload: {} })).toEqual({
        queue: "webhooks",
        name: "fan-out",
        data: { outboxMessageId: id },
        jobId: `outbox-${id}`,
      });
    },
  );

  it("turns a triage request into its run job, keyed by the message", () => {
    const runId = "0193f2a4-1111-7b2a-9d1f-3e5c7a9b1d2f";
    expect(
      routeOutboxMessage({ id, type: "triage.requested", payload: { runId } }),
    ).toEqual({
      queue: "ai-triage",
      name: "run",
      data: { runId },
      jobId: `outbox-${id}`,
    });
  });

  it("routes an unknown type nowhere", () => {
    expect(
      routeOutboxMessage({ id, type: "something.else", payload: {} }),
    ).toBeUndefined();
  });

  it("refuses a malformed payload", () => {
    expect(() =>
      routeOutboxMessage({ id, type: "stream.check_requested", payload: {} }),
    ).toThrow();
  });
});
