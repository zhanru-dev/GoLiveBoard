import { z } from "zod";

import { EventStatus } from "./events.js";

const Instant = z.iso.datetime();

// ---------------------------------------------------------------- runbook

const TASK_TITLE_MAX_LENGTH = 200;

export const TaskStatus = z.enum(["TODO", "DONE"]);
export type TaskStatus = z.infer<typeof TaskStatus>;

const Person = z.object({ userId: z.uuid(), name: z.string() });

/** One runbook task (FR-LC-1); its `version` is also its `ETag`. */
export const RunbookTask = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  title: z.string(),
  isCritical: z.boolean(),
  status: TaskStatus,
  /** 1-based place in the runbook. */
  position: z.int().min(1),
  owner: Person.nullable(),
  dueAt: Instant.nullable(),
  completedAt: Instant.nullable(),
  completedBy: Person.nullable(),
  version: z.int().min(1),
});
export type RunbookTask = z.infer<typeof RunbookTask>;

const TaskTitle = z
  .string()
  .trim()
  .min(1, { error: "Enter what needs checking" })
  .max(TASK_TITLE_MAX_LENGTH);

/** New tasks go to the end of the runbook. */
export const CreateRunbookTaskRequest = z.object({
  title: TaskTitle,
  isCritical: z.boolean().default(false),
  ownerUserId: z.uuid().nullable().default(null),
  dueAt: Instant.nullable().default(null),
});
export type CreateRunbookTaskRequest = z.infer<typeof CreateRunbookTaskRequest>;

/** `status: "DONE"` completes a task, `"TODO"` reopens it. */
export const UpdateRunbookTaskRequest = z
  .object({
    title: TaskTitle,
    isCritical: z.boolean(),
    ownerUserId: z.uuid().nullable(),
    dueAt: Instant.nullable(),
    status: TaskStatus,
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    error: "Change at least one field",
  });
export type UpdateRunbookTaskRequest = z.infer<typeof UpdateRunbookTaskRequest>;

/** Places the task right after `after`, or first when `after` is null. */
export const MoveRunbookTaskRequest = z.object({ after: z.uuid().nullable() });
export type MoveRunbookTaskRequest = z.infer<typeof MoveRunbookTaskRequest>;

// ---------------------------------------------------------- access policy

export const AccessMode = z.enum(["PUBLIC", "EMAIL_DOMAIN", "INVITE_ONLY"]);
export type AccessMode = z.infer<typeof AccessMode>;

const MAX_ALLOWED_DOMAINS = 20;
/** A DNS name such as "example.co.uk": labels of letters, digits and hyphens. */
const DOMAIN_PATTERN =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const EmailDomain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(DOMAIN_PATTERN, { error: "Enter a domain such as example.com" });

export const AccessPolicy = z.object({
  mode: AccessMode,
  allowedDomains: z.array(z.string()),
  privacyNoticeVersion: z.string(),
  version: z.int().min(1),
  updatedAt: Instant,
});
export type AccessPolicy = z.infer<typeof AccessPolicy>;

/**
 * Domains are required for `EMAIL_DOMAIN` and refused for the other modes, so
 * a policy never carries a list that does nothing.
 */
export const PutAccessPolicyRequest = z
  .object({
    mode: AccessMode,
    allowedDomains: z
      .array(EmailDomain)
      .max(MAX_ALLOWED_DOMAINS)
      .default([])
      .transform((domains) => [...new Set(domains)]),
    privacyNoticeVersion: z.string().trim().min(1).max(50),
  })
  .refine(
    (policy) =>
      (policy.mode === "EMAIL_DOMAIN") === policy.allowedDomains.length > 0,
    {
      path: ["allowedDomains"],
      error: "List the allowed domains for EMAIL_DOMAIN, and only then.",
    },
  );
export type PutAccessPolicyRequest = z.infer<typeof PutAccessPolicyRequest>;

// -------------------------------------------------------------- readiness

/** The criteria of readiness rule version 1 (docs/03 section 3). */
export const ReadinessCriterion = z.enum([
  "ACCESS_POLICY",
  "STREAM_REACHABLE",
  "CRITICAL_TASKS_DONE",
  "HOLDING_SLATE",
  "ALL_TASKS_DONE",
  "OWNER_AND_DESCRIPTION",
]);
export type ReadinessCriterion = z.infer<typeof ReadinessCriterion>;

/** Where in Launch Control a criterion is fixed. */
export const ReadinessSection = z.enum([
  "ACCESS_POLICY",
  "STREAM",
  "RUNBOOK",
  "HOLDING_SLATE",
  "DETAILS",
]);
export type ReadinessSection = z.infer<typeof ReadinessSection>;

export const CriterionResult = z.object({
  criterion: ReadinessCriterion,
  score: z.int().min(0),
  maxScore: z.int().min(1),
  /** True when this criterion currently blocks READY and LIVE. */
  blocking: z.boolean(),
  /** What the score is based on, in words, e.g. "2 of 3 critical tasks done". */
  evidence: z.string(),
});
export type CriterionResult = z.infer<typeof CriterionResult>;

export const Blocker = z.object({
  criterion: ReadinessCriterion,
  evidence: z.string(),
});
export type Blocker = z.infer<typeof Blocker>;

export const NextAction = z.object({
  criterion: ReadinessCriterion,
  action: z.string(),
  /** Points the score gains when this is done. */
  gain: z.int().min(1),
  /** Whether doing it removes a hard blocker. */
  unblocks: z.boolean(),
  section: ReadinessSection,
});
export type NextAction = z.infer<typeof NextAction>;

/** The one thing to do next with an event, as Launch Control hands it over. */
export const CurrentTaskKind = z.enum([
  "START_CONFIGURING",
  "SET_ACCESS_POLICY",
  "CONFIRM_STREAM",
  "UPLOAD_HOLDING_SLATE",
  "FINISH_CRITICAL_TASKS",
  "MARK_READY",
  "WAIT_FOR_START",
  "GO_LIVE",
  "RUN_LIVE",
  "COMPLETE_EVENT",
  "READ_REPORT",
  "NOTHING",
]);
export type CurrentTaskKind = z.infer<typeof CurrentTaskKind>;

/** Something the system is doing for the task, while it does it. */
export const TaskWaiting = z.object({
  /** In the user's words, e.g. "Checking the stream". */
  what: z.string(),
  since: Instant,
  /** True once it has taken far longer than it should. */
  stuck: z.boolean(),
});
export type TaskWaiting = z.infer<typeof TaskWaiting>;

export const CurrentTask = z.object({
  kind: CurrentTaskKind,
  /** In the user's words, e.g. "Confirm the video stream". */
  title: z.string(),
  /** Why it is next, with the evidence. */
  reason: z.string(),
  /** What happens once it is done. */
  outcome: z.string(),
  /** False when the viewer may not do it (an Analyst, say). */
  canAct: z.boolean(),
  /** The Launch Control section where it is done, if any. */
  section: ReadinessSection.nullable(),
  /** Set while the system is working on it, e.g. checking the stream. */
  waiting: TaskWaiting.nullable(),
});
export type CurrentTask = z.infer<typeof CurrentTask>;

/** A step that must be done before another one can be. */
export const StepNeed = z.object({
  kind: CurrentTaskKind,
  title: z.string(),
});
export type StepNeed = z.infer<typeof StepNeed>;

/** One step of preparing an event, in order, while it is being prepared. */
export const PreparationStep = z.object({
  kind: CurrentTaskKind,
  title: z.string(),
  state: z.enum(["DONE", "CURRENT", "TO_DO"]),
  /**
   * The Launch Control section where the step is done, so it can be opened
   * and changed at any time; null for a move (marking the event ready).
   */
  section: ReadinessSection.nullable(),
  /** What must be done first, in order; empty unless the step is locked. */
  needs: z.array(StepNeed),
});
export type PreparationStep = z.infer<typeof PreparationStep>;

/** Body of `GET /events/:id/readiness` (FR-LC-2 to FR-LC-4). */
export const Readiness = z.object({
  ruleVersion: z.int().min(1),
  assessedAt: Instant,
  score: z.int().min(0).max(100),
  criteria: z.array(CriterionResult),
  blockers: z.array(Blocker),
  nextActions: z.array(NextAction),
  /** The next thing to do with the event, for whoever asks. */
  task: CurrentTask,
  /**
   * The preparation steps and where the event is in them, until the event
   * ends: once it is ready and while it is live, each still opens its form.
   * Empty once it has ended, been archived or cancelled.
   */
  steps: z.array(PreparationStep),
});
export type Readiness = z.infer<typeof Readiness>;

// ------------------------------------------------------------ transitions

/** Body of `POST /events/:id/transitions`. */
export const TransitionRequest = z.object({ to: EventStatus });
export type TransitionRequest = z.infer<typeof TransitionRequest>;
