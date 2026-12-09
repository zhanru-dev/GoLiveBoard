import { describe, expect, it } from "vitest";

import { demoGuideSteps, type DemoProgress } from "./demo-guide-steps";

const SEED: DemoProgress = {
  events: [
    { id: "draft", slug: "all-hands", title: "All-hands", status: "DRAFT" },
    {
      id: "prep",
      slug: "autumn",
      title: "Autumn product launch",
      status: "CONFIGURING",
    },
    {
      id: "past",
      slug: "conference",
      title: "Customer conference",
      status: "COMPLETED",
    },
  ],
  openedLaunchControl: false,
  tickedTask: false,
  registered: false,
  triaged: false,
  openedReport: false,
};

describe("demoGuideSteps", () => {
  it("names the event to prepare in the first step's action (the first-use report, December 2026)", () => {
    expect(demoGuideSteps(SEED)[0]?.action).toBe(
      "Continue preparing Autumn product launch",
    );
    expect(demoGuideSteps({ ...SEED, events: [] })[0]?.action).toBe("Open it");
  });

  it("points each step at the seeded event it needs", () => {
    const hrefs = Object.fromEntries(
      demoGuideSteps(SEED).map((s) => [s.id, s.href]),
    );

    expect(hrefs).toEqual({
      "launch-control": "/events/prep",
      task: "/events/prep#runbook",
      register: "/e/autumn",
      triage: "/events/prep#live-interaction",
      report: "/events/past/report",
    });
  });

  it("ticks each step from what this browser has done", () => {
    const steps = demoGuideSteps({
      ...SEED,
      openedLaunchControl: true,
      tickedTask: true,
      registered: true,
      triaged: true,
      openedReport: true,
    });

    expect(steps.every((step) => step.done)).toBe(true);
  });

  it("offers every step, leading to the events list, until the events have loaded", () => {
    const steps = demoGuideSteps({ ...SEED, events: undefined });

    expect(steps).toHaveLength(5);
    expect(steps.every((s) => s.href === "/events")).toBe(true);
  });

  it("follows the event once it is ready and while it is live (the first-use recheck, December 2026)", () => {
    for (const status of ["READY", "LIVE"] as const) {
      const steps = demoGuideSteps({
        ...SEED,
        events: SEED.events?.map((event) =>
          event.id === "prep" ? { ...event, status } : event,
        ),
      });

      expect(Object.fromEntries(steps.map((s) => [s.id, s.href]))).toEqual({
        "launch-control": "/events/prep",
        task: "/events/prep#runbook",
        register: "/e/autumn",
        triage: "/events/prep#live-interaction",
        report: "/events/past/report",
      });
      expect(steps[0]?.action).toBe("Open Autumn product launch");
      expect(steps.find((s) => s.id === "register")?.external).toBe(true);
    }
  });

  it("offers no step that needs the event once it has ended, done or not", () => {
    for (const registered of [false, true]) {
      const steps = demoGuideSteps({
        ...SEED,
        registered,
        events: SEED.events?.map((event) =>
          event.id === "prep" ? { ...event, status: "COMPLETED" } : event,
        ),
      });

      expect(steps.map((s) => s.id)).toEqual(["launch-control", "report"]);
      expect(steps[0]?.action).toBe("Open it");
    }
  });
});
