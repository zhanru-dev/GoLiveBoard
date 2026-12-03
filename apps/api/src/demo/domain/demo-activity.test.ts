import { describe, expect, it } from "vitest";

import { DEMO_SEED_ATTENDEES, demoActivity } from "./demo-activity.js";

const MINUTES = 6 * 60;

describe("demoActivity", () => {
  const activity = demoActivity(MINUTES);
  const came = activity.attendees.flatMap((person, index) =>
    person.watched.length > 0 ? [index] : [],
  );
  const viewersAt = (minute: number) =>
    activity.attendees.filter(({ watched }) =>
      watched.some(([from, to]) => minute >= from && minute < to),
    ).length;

  it("is the same every time it runs", () => {
    expect(demoActivity(MINUTES)).toEqual(activity);
  });

  it("registers the seed's attendees; fewer confirm, and fewer still come", () => {
    const verified = activity.attendees.filter(({ verified }) => verified);

    expect(activity.attendees).toHaveLength(DEMO_SEED_ATTENDEES);
    expect(verified.length).toBeLessThan(DEMO_SEED_ATTENDEES);
    expect(came.length).toBeLessThan(verified.length);
    expect(came.length).toBeGreaterThan(100);
    // Only a confirmed attendee can watch.
    for (const index of came) {
      expect(activity.attendees[index]?.verified).toBe(true);
    }
  });

  it("gives each attendee a different address, on a reserved domain", () => {
    const emails = activity.attendees.map(({ email }) => email);

    expect(new Set(emails).size).toBe(emails.length);
    for (const email of emails) {
      expect(email).toMatch(/^[a-z0-9.]+@[a-z]+\.example$/);
    }
  });

  it("keeps what each attendee watched inside the event, in order and apart", () => {
    for (const { watched } of activity.attendees) {
      let end = 0;
      for (const [from, to] of watched) {
        expect(from).toBeGreaterThanOrEqual(end);
        expect(to).toBeGreaterThan(from);
        expect(to).toBeLessThanOrEqual(MINUTES);
        end = to;
      }
    }
  });

  it("has people step away and back in the morning, not a flat line", () => {
    const morning = Array.from({ length: 60 }, (_, minute) =>
      viewersAt(70 + minute),
    );

    expect(new Set(morning).size).toBeGreaterThan(5);
  });

  it("shows a lunch dip, and some leaving during the outage", () => {
    const { openedMinute, resolvedMinute } = activity.outage;

    expect(viewersAt(100)).toBeGreaterThan(2 * viewersAt(225));
    expect(viewersAt(280)).toBeGreaterThan(2 * viewersAt(225));
    expect(viewersAt(openedMinute)).toBeLessThan(viewersAt(openedMinute - 1));
    expect(viewersAt(resolvedMinute + 1)).toBeGreaterThan(
      viewersAt(openedMinute),
    );
  });

  it("has only attendees who came write, ask and vote, each once", () => {
    const cameSet = new Set(came);
    for (const { author } of activity.chat) {
      if (author !== "manager") {
        expect(cameSet.has(author)).toBe(true);
      }
    }
    for (const { author, voters } of activity.questions) {
      expect(cameSet.has(author)).toBe(true);
      expect(new Set(voters).size).toBe(voters.length);
      expect(voters.every((voter) => cameSet.has(voter))).toBe(true);
    }
    const pollVoters = activity.poll.options.flatMap(({ voters }) => voters);
    expect(new Set(pollVoters).size).toBe(pollVoters.length);
    expect(pollVoters.every((voter) => cameSet.has(voter))).toBe(true);
    expect(pollVoters.length).toBeGreaterThan(50);
  });

  it("answers most questions after they were asked, and leaves some open", () => {
    const answered = activity.questions.filter(({ answer }) => answer !== null);

    expect(answered.length).toBeGreaterThan(activity.questions.length / 2);
    expect(answered.length).toBeLessThan(activity.questions.length);
    for (const { minute, answer } of answered) {
      expect(answer?.minute).toBeGreaterThan(minute);
    }
  });

  it("places every moment inside the event, the chat in order", () => {
    const minutes = [
      ...activity.chat.map(({ minute }) => minute),
      ...activity.questions.flatMap(({ minute, answer }) => [
        minute,
        answer?.minute ?? minute,
      ]),
      activity.poll.openedMinute,
      activity.poll.closedMinute,
      activity.outage.openedMinute,
      activity.outage.resolvedMinute,
    ];
    for (const minute of minutes) {
      expect(minute).toBeGreaterThanOrEqual(0);
      expect(minute).toBeLessThan(MINUTES);
    }
    const chat = activity.chat.map(({ minute }) => minute);
    expect(chat).toEqual([...chat].sort((a, b) => a - b));
  });

  it("moves through the lifecycle, live over the event, completed at its end", () => {
    expect(activity.transitions.map(({ from, to }) => `${from}>${to}`)).toEqual(
      [
        "DRAFT>CONFIGURING",
        "CONFIGURING>READY",
        "READY>LIVE",
        "LIVE>COMPLETED",
      ],
    );
    const live = activity.transitions.find(({ to }) => to === "LIVE");
    const completed = activity.transitions.find(({ to }) => to === "COMPLETED");
    expect(live?.minute).toBeLessThanOrEqual(0);
    expect(completed?.minute).toBe(MINUTES);
    // All on the day: the operations room shows times of day only.
    const minutes = activity.transitions.map(({ minute }) => minute);
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    expect(Math.min(...minutes)).toBeGreaterThan(-12 * 60);
  });
});
