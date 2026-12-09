# 03 · Domain and data model

## 1. Bounded areas

| Area                 | Owns                                                                           | Key rules                                                                                |
| -------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Identity and tenancy | users, workspaces, memberships, sessions, team invitations                     | Everything staff can see belongs to one workspace; roles are read fresh on every request |
| Event preparation    | events, runbook tasks, access policies, assets, stream checks, incidents       | The lifecycle state machine; hard blockers gate `READY` and `LIVE`                       |
| Audience             | attendees, invitations, verification, attendee sessions, reminders, attendance | Eligibility re-checked on every request; personal data has a retention limit             |
| Live interaction     | chat messages, questions, votes, real-time journals, triage runs               | No lost or duplicated messages; moderation is audited; AI only suggests                  |
| Record               | audit entries, outbox, webhooks, reports, idempotency records                  | Side effects happen exactly when the change commits                                      |

## 2. Event lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> CONFIGURING
  CONFIGURING --> READY: no hard blockers
  READY --> CONFIGURING
  READY --> LIVE: no hard blockers
  LIVE --> COMPLETED
  COMPLETED --> ARCHIVED
  DRAFT --> CANCELLED
  CONFIGURING --> CANCELLED
  READY --> CANCELLED
  CANCELLED --> ARCHIVED
  ARCHIVED --> [*]
```

The transition table lives in `apps/api/src/events/domain/lifecycle.ts` as data, not as scattered `if` statements. A transition is applied inside one transaction:

1. lock the event row (`SELECT … FOR NO KEY UPDATE`, which unlike `FOR UPDATE` lets foreign-key checks from rows that merely point at the event proceed);
2. check the transition is allowed from the **current** status;
3. for `READY` and `LIVE`, evaluate readiness from the current data and reject if any hard blocker remains;
4. update the status and version, write the audit entry (including the readiness result) and the outbox message.

Because step 1 serialises concurrent requests for the same event, two simultaneous "go live" requests produce one success and one `409`.

Every write to something that belongs to an event (runbook tasks, access policy, stream, assets) takes the same row lock first, and so does the worker before it records a stream check (a check is evidence for readiness: it waits for a transition that has already judged readiness, and lands after it; under the lock it re-reads the status and drops the result if the event was archived meanwhile) (`lockWritableEvent` in `apps/api/src/events/event-lock.queries.ts`). That gives three guarantees with one rule: a transition's readiness check sees no half-finished change and none can commit before it; an archived event cannot receive a write that started just before it was archived; and runbook positions stay `1, 2, 3…` under concurrent adds and moves.

## 3. Readiness rules

Readiness is a **pure function** of the event's current data: `assessReadiness(input, ruleVersion) → { score, criteria[], blockers[], nextActions[] }`. It has no database or clock access; the caller passes everything in, including "now".

| Criterion                                                  | Max points | Hard blocker when        |
| ---------------------------------------------------------- | ---------- | ------------------------ |
| Access policy configured                                   | 20         | missing                  |
| Stream reachable (latest check succeeded within 5 minutes) | 25         | failing or never checked |
| Critical runbook tasks done                                | 25         | any critical task open   |
| Holding slate uploaded                                     | 10         | missing                  |
| All runbook tasks done                                     | 10         | —                        |
| Owner assigned and description written                     | 10         | —                        |

Staff see the runbook as the event's **checklist**, and its tasks as **checks**: one name in Launch Control, readiness, the demo guide and the docs for people (the owner's walkthrough, December 2026, found three: "Runbook", "Finish the critical checks", "Critical tasks done"). The code, the API and the data keep "runbook" and "task".

Scoring details in rule version 1: "All runbook tasks done" gives points in proportion to completed tasks, rounded down, and 0 for an empty runbook (an event with no plan is not ready); "Owner assigned and description written" gives 5 points for each; the other criteria are all or nothing, and a runbook without critical tasks passes "Critical runbook tasks done". Next actions list those that remove a hard blocker first, then by points gained, then in table order. A transition to `READY` or `LIVE` stores the rule version and score in its audit entry.

Stream checks count only for the URL they checked: changing the stream URL makes the stream "not checked yet" until the new URL is checked. An event may also have a backup stream (FR-ST-5): each slot then has two checks, one per `role` (`MAIN`, `BACKUP`), each judged against the previous check of its own stream. Readiness and incidents follow the main stream only. Setting the URL queues a check at once, and Managers can ask for one at any time, because scheduled checks start only an hour before the event while readiness needs a check under 5 minutes old.

Rule changes create a new rule version; tests pin each version's behaviour.

**Rule version 2** (December 2026, the current one) changes one thing: an event with no critical tasks no longer passes "Critical runbook tasks done" by default. It is a hard blocker ("No critical checks have been added.") until the team adds critical checks, or a Manager confirms the event needs none (`POST /events/:id/critical-checks-waiver`, recorded in `Event.criticalChecksWaivedAt` and the audit trail, once). An independent review had found that a brand-new event with an empty runbook showed "critical checks done" and could be marked ready, though nobody had thought about it. Assessments store their rule version, so ones made under version 1 still read as they were judged. The same review led to two defaults: whoever creates an event owns it unless the request names someone else (or asks for nobody with `ownerUserId: null`), and a first access policy starts at privacy notice version "1".

### 3.1 The current task

Next actions are ordered by points, which is right for raising a score but not for a person preparing an event. The readiness response therefore also carries one **current task** and, while the event is being prepared, the **preparation steps**, from a second pure function, `currentTask({ status, startsAt, endsAt, now, canEdit, readiness })` (`apps/api/src/launch-control/domain/current-task.ts`):

- A draft's task is to start preparing it. While it is being prepared, the task is the first hard blocker in a person's order (who can attend, the stream, the holding slate, the critical checks), then marking it ready. The steps show each of these as done, current or to do. They stay once the event is ready and while it is live, every one done unless its criterion fails again (a stream check, say), so any of them can still be opened and changed; once the event has ended, been archived or cancelled, there are none. Each step also carries the section where it is done (`null` for marking ready, a move) and what it still `needs`: the preparation steps do not depend on each other, so they need nothing and can be done or changed in any order; marking ready needs every blocked step (and, in a draft, starting to prepare it first).
- A ready event is sent back to any blocker that has reappeared (a failed stream check, say), since going live would be refused; otherwise it waits until an hour before the start, when stream checks begin, and then the task is to go live. Before then, a stream check that succeeded and has only gone stale sends it nowhere: checks begin again by themselves, and the waiting task says the event does not go live by itself. Going live early (**Go live early** under More actions, or **Go live now** on the card in the demo, where visitors came to try it now) asks for a stream check first when the last one is too old, says the stream is being checked, and goes live once the check succeeds; when it fails, the card is the stream's again and nothing goes live.
- A live event is run from the operations room until its end time, then the task is to complete it; a completed event leads to its report; archived and cancelled events ask for nothing. Going live opens the operations room and completing opens the report, and the events list opens a live or completed event there too.

It is built only from the readiness assessment and the lifecycle, so a move it offers is never refused, and Launch Control offers no other step forward: besides the task's own move, its "More actions" hold only corrections and exits (back to draft or configuring, cancel, archive), and going live or completing early, each confirmed. `canAct` is false for a task the viewer may not do (an Analyst preparing an event), and the task still shows.

Launch Control shows the task first, with only what it needs: the access policy form, the stream URL, the holding slate upload, or the open critical checks (`task-actions.tsx`). Beside it, from the draft until the event ends, are the steps (`step-list.tsx`; on a phone, folded into one line above the card), in the same place at every stage, so nothing moves from one step to the next; a draft's score is under the card. Any step can be opened in the editor in place of the task, with its form and a way back to the current step at the top; the current task's card stays mounted, hidden, so what was typed there is kept, and so is what was typed in a step opened before. A step done there says so and offers to continue with the current step. A locked step (marking ready, while something blocks it) does not replace the editor: it says, under itself in the list, what it still needs, each need a link to its step, marked "(current step)" when it is the one in the editor. Every other section is under **All settings**, closed by default and not rendered until opened; a link to a section (`#runbook`) opens it there. The access policy, the stream and the holding slate are steps: while the steps are shown, they are not repeated under All settings, and its link to one (or a link such as `#stream`) opens the step instead; the stream's step also lists its recent checks. Once the event is live, an opened step says what saving it does now: a stricter registration rule disconnects the attendees it no longer admits, a new stream link moves attendees within seconds, the holding slate shows whenever the stream is on hold, and the checklist is locked. While the event is live, chat and Q&A are in the operations room. If the event moves on elsewhere (a colleague, another tab) while the task's form holds unsaved input, the card keeps the task and the input, says what is next, and lets the user discard it.

While the system works on the task, the task says so in `waiting` (what, since when, and whether it is stuck). Today that is the stream check staff asked for: saving the URL or "Check now" records `Event.streamCheckRequestedAt` (not a change to the event, so `version` stays), and until a check of the current URL lands after it, the task is "Checking the stream", stuck after a minute (the worker may be down). Launch Control then looks every 2 seconds instead of 10 and holds back "Check now". When the task changes because it is done (its step is now done, or the event made the task's move), the card says what was done and how the score moved ("Done: Decide who can attend. Readiness 35 → 55."); when the change followed the user's own action in the card, focus moves to the new task's title, otherwise it is only announced.

## 4. Entity relationship diagrams

### 4.1 Identity and tenancy

```mermaid
erDiagram
  User ||--o{ Membership : has
  Workspace ||--o{ Membership : has
  User ||--o{ Session : signs_in_with
  Workspace ||--o{ TeamInvitation : sends
  User ||--o{ PasswordResetToken : requests
  User ||--o{ RecoveryCode : keeps
  SignUpCode ||--o{ SignUpCodeUse : used_by
  InviteRequest }o--o| SignUpCode : approved_with
  User ||--o| SignUpCodeUse : signed_up_with

  User {
    uuid id PK
    citext email UK
    text name
    text passwordHash
    timestamptz disabledAt
  }
  Workspace {
    uuid id PK
    text name
    int retentionDays
    boolean isDemo
  }
  Membership {
    uuid id PK
    uuid workspaceId FK
    uuid userId FK
    enum role "OWNER | MANAGER | ANALYST"
  }
  Session {
    uuid id PK
    uuid userId FK
    uuid activeWorkspaceId FK
    text refreshTokenHash UK
    text previousRefreshTokenHash
    timestamptz rotatedAt
    timestamptz refreshExpiresAt
    timestamptz revokedAt
  }
  TeamInvitation {
    uuid id PK
    uuid workspaceId FK
    citext email
    enum role
    text tokenHash UK
    timestamptz expiresAt
    timestamptz acceptedAt
    timestamptz revokedAt
  }
  RecoveryCode {
    uuid id PK
    uuid userId FK
    bytea digest "SHA-256 of the code"
    timestamptz usedAt
  }
  PasswordResetToken {
    uuid id PK
    uuid userId FK
    text tokenHash UK
    timestamptz expiresAt
    timestamptz usedAt
  }
  SignUpCode {
    uuid id PK
    text label UK
    bytea digest UK "SHA-256 of the code"
    int maxUses "null: no limit"
    timestamptz expiresAt
    timestamptz withdrawnAt
    citext email "an approved request's address, or null"
  }
  InviteRequest {
    uuid id PK
    text name
    citext email "one waiting per address"
    text reason
    enum status "PENDING | APPROVED | DECLINED"
    timestamptz decidedAt
  }
  SignUpCodeUse {
    uuid id PK
    uuid codeId FK
    uuid userId FK,UK
    timestamptz usedAt
  }
```

### 4.2 Event preparation

```mermaid
erDiagram
  Workspace ||--o{ Event : owns
  Event ||--o{ RunbookTask : has
  Event ||--o| AccessPolicy : has
  Event ||--o{ Asset : has
  Event ||--o{ StreamCheck : has
  Event ||--o{ Incident : has

  Event {
    uuid id PK
    uuid workspaceId FK
    text slug UK
    text title
    text description
    timestamptz startsAt
    timestamptz endsAt
    text timeZone
    uuid ownerUserId FK
    int expectedAttendance
    enum status
    text streamUrl
    text backupStreamUrl
    int version
    bigint chatSequence
    bigint questionsSequence
    boolean questionsPreModerated
    timestamptz onHoldSince
    timestamptz onBackupSince
    timestamptz createdAt
    timestamptz updatedAt
  }
  RunbookTask {
    uuid id PK
    uuid eventId FK
    text title
    boolean isCritical
    enum status "TODO | DONE"
    int position
    uuid ownerUserId FK
    timestamptz dueAt
    timestamptz completedAt
    uuid completedById FK
    int version
  }
  AccessPolicy {
    uuid eventId PK
    enum mode "PUBLIC | EMAIL_DOMAIN | INVITE_ONLY"
    text_array allowedDomains
    text privacyNoticeVersion
    int version
  }
  Asset {
    uuid id PK
    uuid eventId FK
    enum kind "HOLDING_SLATE"
    text storageKey UK
    enum status "PENDING | READY | REJECTED"
    text contentType
    int sizeBytes
  }
  StreamCheck {
    uuid id PK
    uuid eventId FK
    enum role
    text url
    timestamptz slot
    timestamptz checkedAt
    boolean ok
    int httpStatus
    int latencyMs
    text failure
  }
  Incident {
    uuid id PK
    uuid eventId FK
    enum kind "STREAM_UNREACHABLE"
    timestamptz openedAt
    timestamptz resolvedAt
  }
```

### 4.3 Audience and live interaction

```mermaid
erDiagram
  Event ||--o{ Attendee : registers
  Event ||--o{ AttendeeInvitation : invites
  Attendee ||--o{ AttendeeVerificationToken : verifies_with
  Attendee ||--o{ AttendeeSession : watches_with
  Attendee ||--o{ ReminderDelivery : receives
  Attendee ||--o{ TimeChangeNotice : is_told
  Attendee ||--o{ DemoInboxMessage : receives_in_demo
  Attendee ||--o{ AttendanceMinute : attends
  Event ||--o{ ChatMessage : has
  Event ||--o{ Question : has
  Question ||--o{ QuestionVote : receives
  Event ||--o{ Poll : runs
  Poll ||--o{ PollOption : offers
  Poll ||--o{ PollVote : receives
  PollOption ||--o{ PollVote : chosen_in
  Attendee ||--o{ PollVote : answers
  Event ||--o{ RealtimeJournal : records
  Event ||--o{ TriageRun : has

  Attendee {
    uuid id PK
    uuid eventId FK
    citext email "unique per event"
    text name
    enum status "PENDING | VERIFIED | REVOKED | ERASED"
    text consentNoticeVersion
    timestamptz consentedAt
    boolean remindersOptIn
    timestamptz verifiedAt
    timestamptz revokedAt
    timestamptz erasedAt
    text demoInboxKeyHash "demo workspace only"
  }
  AttendeeInvitation {
    uuid id PK
    uuid eventId FK
    citext email "one live per event"
    timestamptz revokedAt
  }
  AttendeeVerificationToken {
    uuid id PK
    uuid attendeeId FK
    text tokenHash "SHA-256"
    timestamptz expiresAt "15 minutes"
    timestamptz usedAt
  }
  AttendeeSession {
    uuid id PK
    uuid attendeeId FK
    text tokenHash "SHA-256"
    timestamptz expiresAt
  }
  ReminderDelivery {
    uuid attendeeId PK
    enum kind PK "DAY_BEFORE | HOUR_BEFORE"
  }
  TimeChangeNotice {
    uuid id PK
    uuid attendeeId FK
    timestamptz startsAt "the new time"
    timestamptz endsAt
    timestamptz settledAt "sent, or no longer to send"
  }
  DemoInboxMessage {
    uuid id PK
    uuid attendeeId FK
    text inboxKeyHash
    text subject
    text text
  }
  AttendanceMinute {
    uuid eventId PK
    uuid attendeeId PK
    timestamptz minute PK
  }
  ChatMessage {
    uuid id PK
    uuid eventId FK
    bigint sequence
    uuid authorAttendeeId FK
    uuid authorUserId FK
    uuid clientMessageId
    text body
    timestamptz deletedAt
    uuid deletedById FK
  }
  Question {
    uuid id PK
    uuid eventId FK
    uuid authorAttendeeId FK
    uuid authorUserId FK
    text body
    enum status "PENDING | PUBLISHED | HIDDEN | ANSWERED"
    smallint pinSlot
    uuid mergedIntoId FK
    int voteCount
    text answer
    timestamptz answeredAt
    int version
  }
  Poll {
    uuid id PK
    uuid eventId FK
    text question
    enum status "DRAFT | OPEN | CLOSED"
    int version
    timestamptz openedAt
    timestamptz closedAt
  }
  PollOption {
    uuid id PK
    uuid pollId FK
    smallint position
    text label
    int voteCount
  }
  PollVote {
    uuid pollId PK
    uuid attendeeId PK
    uuid optionId FK
  }
  RealtimeJournal {
    uuid eventId PK
    enum channel PK "CHAT | QUESTIONS"
    bigint sequence PK
    text kind
    uuid entityId
  }
  TriageRun {
    uuid id PK
    uuid eventId FK
    enum status "QUEUED | RUNNING | SUCCEEDED | FAILED | TIMED_OUT"
    uuid[] questionIds
    jsonb suggestions
    text failure
    text model
    int latencyMs
    int inputTokens
    int outputTokens
    int costMicros
    enum decision "PENDING | ACCEPTED | PARTIAL | REJECTED"
  }
```

A `TriageRun` (FR-RN-6, ADR-0012) records what it was given (the IDs of up to 200 open questions, pending or published and not merged), what the model suggested, why it failed, and its model, latency, tokens and cost in millionths of a dollar. CHECK constraints keep it consistent: suggestions exactly when it succeeded, a failure exactly when it failed or timed out, a finish time exactly when done, a decision only once it succeeded; a partial unique index allows one queued or running run per event. Accepting groups sets `Question.mergedIntoId` on the others: a merged question is no longer public (its author and moderators still see it), loses its pin, can never be pinned again and takes no votes, and its votes move to the question it was merged into, one per attendee. A merge never hides a public question behind one nobody else sees: a group merges only into a representative that is published or answered when the moderator decides, and leaves hidden members alone. `TriageSpend (workspaceId, day, runs, spentMicros, reservedMicros)` keeps what each workspace spends per UK day apart from the runs, so deleting events (the demo's nightly reset) gives nothing back; a run reserves its worst cost while it runs (its prompt at one token a byte, and its whole output allowance, at the dearest price), and the reservation becomes its real cost when it ends, once, whoever ends it. That is what the provider billed, a refused or cut-off answer included; the worst cost when the model timed out, the run was interrupted, or the provider answered but its usage could not be read; nothing when the model was never called or the provider refused the request. A run deleted with its event before it ended counts its worst cost, at the next sweep.

### 4.4 Record

```mermaid
erDiagram
  Workspace ||--o{ AuditEntry : records
  Workspace ||--o{ OutboxMessage : emits
  Workspace ||--o{ WebhookEndpoint : configures
  WebhookEndpoint ||--o{ WebhookDelivery : receives
  OutboxMessage ||--o{ WebhookDelivery : fans_out_to
  WebhookDelivery ||--o{ WebhookAttempt : has
  Event ||--o| EventReport : summarised_by

  AuditEntry {
    uuid id PK
    uuid workspaceId FK
    uuid eventId FK
    enum actorKind "USER | ATTENDEE | SYSTEM"
    uuid actorUserId FK
    text action
    text targetType
    uuid targetId
    jsonb before
    jsonb after
    text requestId
  }
  OutboxMessage {
    uuid id PK
    uuid workspaceId FK
    text type
    jsonb payload
    jsonb traceContext
    timestamptz dispatchedAt
  }
  WebhookEndpoint {
    uuid id PK
    uuid workspaceId FK
    text url
    text_array eventTypes
    bytea secretCiphertext
    boolean active
  }
  WebhookDelivery {
    uuid id PK
    uuid endpointId FK
    uuid outboxMessageId FK
    enum status "PENDING | SUCCEEDED | FAILED"
    int attempts
    timestamptz nextAttemptAt
  }
  WebhookAttempt {
    uuid id PK
    uuid deliveryId FK
    int statusCode
    int durationMs
    text error
  }
  EventReport {
    uuid eventId PK
    timestamptz generatedAt
    jsonb data
  }
```

`IdempotencyRecord (scope, key, requestHash, responseStatus, responseBody, expiresAt)` stores responses to retried requests for 24 hours. The primary key is `(scope, key)`; the scope names the workspace, the user and the operation (`<workspaceId>:<userId>:create-event`), so a key never replays another user's response. Requests with the same key are serialised by a transaction-scoped advisory lock on the scope and key, and the record is written in the same transaction as the create.

`EventReport (eventId, generatedAt, data)` keeps what the post-event report needs of the attendance minutes, which are deleted 30 days later: the number who attended, the peak, the average and the viewers per minute. It is written in the transaction that moves the event to `COMPLETED`; heartbeats need the event `LIVE` and take its row lock, so no minute can be added after. Everything else in the report (the registration funnel, questions, chat, incidents) is read from the event's records on each request, so a question marked answered after the event still counts. An event that completed before reports were stored gets its row on the first request (its minutes are still there; two first requests at once store one). Whether an event completed is kept in `events.completed_at`, set by the transition and kept when it is archived, so an archived event has a report only if it completed, also after the audit trail is deleted; a migration filled it in for earlier events from the audit trail and stored reports. A CHECK constraint allows it only on completed and archived events.

`PendingFilePurge (prefix, notBefore)` records storage prefixes whose files must be deleted once nothing can write to them any more: the demo reset records the prefixes of the events it deletes, with `notBefore` after the last upload link handed out for them has expired. The worker's maintenance sweep, every 5 minutes, empties each due prefix and only then deletes its row, so a storage outage of any length loses nothing. An earlier build recorded these as `demo.events_deleted` outbox messages with a purge job; a migration copies what those messages describe into the table, and the worker still accepts both the message and the job, recording their prefixes the same way, so an upgrade loses none.

## 5. Invariants and where they are enforced

The rule of thumb: **if a rule must hold under concurrency, the database enforces it**; the application also checks it first so users get a clear error.

| Invariant                                                                                                   | Enforcement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A user is a member of a workspace at most once                                                              | Unique `(workspaceId, userId)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A workspace always has at least one Owner                                                                   | Checked in the transaction that changes roles, with the workspace's memberships locked                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Only the newest invitation link for an address works                                                        | Partial unique index `(workspaceId, email) WHERE acceptedAt IS NULL AND revokedAt IS NULL`; creates for one address are serialised by an advisory lock and revoke the previous one                                                                                                                                                                                                                                                                                                                                                     |
| No session survives a password reset                                                                        | Sign-in re-reads the password hash `FOR SHARE` in the transaction that creates the session; the reset updates the user row, then revokes sessions, in one transaction                                                                                                                                                                                                                                                                                                                                                                  |
| An event ends after it starts                                                                               | Check constraint `ends_at > starts_at`; the API checks the merged values first to name the field                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A retried create never creates twice                                                                        | Primary key `(scope, key)` on `IdempotencyRecord`, written in the create's transaction under an advisory lock on the key                                                                                                                                                                                                                                                                                                                                                                                                               |
| An event cannot reach `READY` or `LIVE` with a hard blocker                                                 | Event row locked, readiness re-evaluated inside the transaction                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Edits based on stale data are rejected                                                                      | `version` compared in the `UPDATE … WHERE id = $1 AND version = $2`; zero rows updated → `412`                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Runbook positions are `1, 2, 3…` per event                                                                  | Every runbook write locks the event row; positions are renumbered in one statement after a move or delete; check constraint `position > 0`                                                                                                                                                                                                                                                                                                                                                                                             |
| An `EMAIL_DOMAIN` policy lists domains, other modes none                                                    | Check constraint on `access_policies`, and the request schema                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| An asset is `READY` only after its bytes are verified                                                       | The browser uploads to `uploads/<key>`; the upload URL signs the declared type and length. `complete` locks the asset row, then the event row, copies the upload to `<key>` (which no presigned URL can write) and checks that copy's size and magic bytes; a mismatch marks it `REJECTED` and only then deletes the files. Reusing the upload URL later cannot change the verified slate                                                                                                                                              |
| A stream-check job that runs twice records one check                                                        | Unique `(eventId, slot, role)` on `StreamCheck` (one check per stream and slot); inserted with `ON CONFLICT DO NOTHING`, and the incident is judged only when a row was inserted                                                                                                                                                                                                                                                                                                                                                       |
| At most one open incident of a kind per event                                                               | Partial unique index `(eventId, kind) WHERE resolvedAt IS NULL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| At most 3 pinned questions per event                                                                        | `pinSlot` in 1–3 (check constraint) + partial unique index `(eventId, pinSlot) WHERE pinSlot IS NOT NULL`                                                                                                                                                                                                                                                                                                                                                                                                                              |
| At most one open poll per event; one answer per attendee and poll, for one of that poll's options (FR-RN-8) | Partial unique index `polls(eventId) WHERE status = 'OPEN'`; primary key `(pollId, attendeeId)`; composite foreign key `(optionId, pollId)` to `poll_options(id, pollId)`; CHECKs that an open poll has `openedAt` and a closed one `closedAt`                                                                                                                                                                                                                                                                                         |
| A written answer only on an answered question                                                               | Check constraints: `answer IS NULL OR status = 'ANSWERED'` (added a release after the columns: expand and contract, docs/06, section 4), `answer` and `answeredAt` set together, 1 to 2000 characters                                                                                                                                                                                                                                                                                                                                  |
| Only published or answered questions are pinned                                                             | CHECK `questions_pinned_are_visible`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| A deleted chat message keeps no text (FR-RN-3)                                                              | CHECK `chat_messages_tombstone_has_no_text`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| One vote per attendee per question                                                                          | Primary key `(questionId, attendeeId)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A retried chat send never duplicates                                                                        | Unique `(eventId, COALESCE(authorAttendeeId, authorUserId), clientMessageId)`                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Real-time sequences have no gaps or duplicates                                                              | Sequence allocated by `UPDATE event SET chatSequence = chatSequence + 1 … RETURNING` in the same transaction as the journal insert; primary key `(eventId, channel, sequence)`                                                                                                                                                                                                                                                                                                                                                         |
| An attendee registers once per event                                                                        | Unique `(eventId, email)` on `Attendee` (citext); a registration inserts with `ON CONFLICT DO NOTHING` and otherwise updates the row it locked                                                                                                                                                                                                                                                                                                                                                                                         |
| A revoked or erased attendee loses access at once                                                           | Every attendee request reloads session, attendee, event and policy and decides again; revoking and erasing also delete their sessions and unused links. Every path takes its locks in one order: the demo workspace lock (demo events), the event's row, the attendee's row, then links and sessions. Registration, verification and reminders decide under the event's lock, so a policy change, a cancellation or a revoked invitation that commits first is the one they see, and none of them can deadlock with a Manager's change |
| An attendee's status and its timestamps agree                                                               | Check constraints on `attendees` (`VERIFIED` has `verifiedAt`, `REVOKED` has `revokedAt`, `ERASED` exactly when `erasedAt`)                                                                                                                                                                                                                                                                                                                                                                                                            |
| Each reminder is sent at most once                                                                          | Unique `(attendeeId, kind)` on `ReminderDelivery`, inserted before sending                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| An email about a change of time is sent at most once, and only for the time that holds                      | Each `TimeChangeNotice` is settled in the transaction that decides to send it, before sending; a change of time settles the open notices of the earlier one (FR-EV-5)                                                                                                                                                                                                                                                                                                                                                                  |
| A webhook is delivered at most once per endpoint per message                                                | Unique `(endpointId, outboxMessageId)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Tokens are single-use                                                                                       | Conditional `UPDATE … SET usedAt = now() WHERE tokenHash = $1 AND usedAt IS NULL AND expiresAt > now()`                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Staff data never crosses workspaces                                                                         | Every query filters by `workspaceId`; cross-tenant tests per endpoint                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

## 6. Identifiers, time and money

- **IDs** are UUID v7 (time-ordered, good index locality), generated by the database with PostgreSQL 18's built-in `uuidv7()`.
- **Public URLs** use the event `slug` (readable title plus random suffix); internal IDs never appear in public pages.
- **Time** is stored as `timestamptz` in UTC. Each event stores an IANA time zone for display. The server never uses the host's local time zone.
- **Email addresses** use the `citext` type, so uniqueness ignores case.
- **AI cost** is stored as an integer number of micro-dollars, never as a floating-point value.

## 7. Indexes

Every foreign key is indexed. Additional indexes follow the main queries:

| Query                                  | Index                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------- |
| Event list per workspace by start time | `(workspaceId, startsAt DESC, id DESC)`                                   |
| Event search by title                  | trigram index on `title` (`pg_trgm`)                                      |
| Real-time catch-up                     | primary key `(eventId, channel, sequence)`                                |
| Published questions by votes           | `(eventId, status, voteCount DESC)`                                       |
| Audit search                           | `(workspaceId, createdAt DESC)`, `(workspaceId, eventId, createdAt DESC)` |
| Outbox relay                           | partial index `(createdAt) WHERE dispatchedAt IS NULL`                    |
| Webhook retries                        | partial index `(nextAttemptAt) WHERE status = 'PENDING'`                  |

## 8. Data retention

| Data                          | Kept for                                                          | Then                                                                                                                                             |
| ----------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Attendee name and email       | Workspace retention period after the event ends (default 90 days) | Anonymised: name becomes "Former attendee", email replaced by a random placeholder under `.invalid`, sessions, links and demo inbox mail deleted |
| Attendee invitations          | Workspace retention period after the event ends                   | Deleted (also at once with an erased attendee's address)                                                                                         |
| Attendee erased on request    | —                                                                 | Anonymised immediately, the same way                                                                                                             |
| Verification and reset tokens | Until used or expired                                             | Deleted by the daily retention job                                                                                                               |
| Attendee sessions             | Until they expire (a day after the event ends)                    | Deleted by the daily retention job                                                                                                               |
| Stream checks                 | 30 days                                                           | Deleted                                                                                                                                          |
| Attendance minutes            | Until the report is generated, plus 30 days                       | Deleted; the report keeps aggregates only                                                                                                        |
| Chat messages and questions   | Lifetime of the event                                             | Deleted with the event; authorship anonymised with the attendee                                                                                  |
| Audit entries                 | 2 years                                                           | Deleted                                                                                                                                          |
| Idempotency records           | 24 hours                                                          | Deleted                                                                                                                                          |
| Webhook delivery attempts     | 30 days                                                           | Deleted                                                                                                                                          |
| Triage runs                   | Lifetime of the event                                             | Deleted with the event; they hold question IDs, never text or names                                                                              |
| Triage spend (per day)        | 2 years                                                           | Deleted; figures only                                                                                                                            |

The daily retention job (`src/attendees/retention-job.ts`, 04:00 UK time) is idempotent: a second run finds nothing to do. Each anonymisation is audited as `SYSTEM` (`attendee.anonymised`), and takes the event's row lock and then the attendee's, like an erasure on request.
