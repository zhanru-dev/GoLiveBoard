# Learnability: a beginner finds their way in minutes

Status: agreed, November 2026; built in steps. Mockups: the Design canvas, page "Learnability". Goal (from the product owner): a first-time user gets going quickly and can discover every feature without help.

## Principles

1. **Guidance lives where the work is**, not in a tour people skip: empty states, a first-run checklist, one-line explanations on each section. A short tour is optional, never forced.
2. **Every step says why and what next.** The product already knows: readiness criteria and next actions are a checklist per event; the lifecycle says what comes after.
3. **Plain words first, terms explained once.** Holding slate, checklist, readiness, hard blocker: a short definition the first time they appear.
4. **The demo teaches by doing.** An interviewer gets a two-minute guided path through the real features.
5. Accessible as everything else: keyboard, screen readers, reduced motion; dismissible and remembered.

## What to build

1. **Getting started checklist** (Events page, new workspaces): create an event; make it ready (Launch Control); invite a teammate; open the ops room; see the public page; (Owner) connect a webhook. Ticks itself from real data; dismissible.
2. **Empty states that teach**: no events, no tasks, no attendees, no questions, nobody else in the team, no webhooks, empty audit trail: what it is, why it matters, the one action to take.
3. **Event navigation**: inside an event, tabs for Launch Control, Ops room, Report and Public page, each with a one-line description; the sidebar shows the next upcoming or live event.
4. **Lifecycle stepper** on every event: where it is (Draft → Configuring → Ready → Live → Completed) and the next step in words ("Clear 3 blockers to mark it ready").
5. **Section explainers and a glossary**: each Launch Control section opens with why it matters; terms have an accessible popover definition.
6. **Guided demo**: a panel in the demo workspace with 5 short tasks that use what the demo allows (tick a critical task and watch the score; choose who can register; register as an attendee and confirm from the demo inbox; ask a question and let AI group it; open last week's report).
7. **Help and feature map** (/help): every feature in one page, grouped by before / during / after the event, each linking to where it lives.

## Progress

- Done in the first PR: 3 (event navigation), 4 (lifecycle and next step), 5 (section explainers and glossary).
- Done in the second: 1 (getting-started checklist) and 7 (help and feature map, linked from the sidebar).
- Done in the third: 6 (guided demo).
- Replaced later: the lifecycle's "next step" line (4). A usability walkthrough in December 2026 found that knowing the next step in words was not enough: every section was still shown at once, so people had to find where to do it. Launch Control now opens with a **current task card**: one task with why and what follows, its one action (a move, or a link to the operations room or the report), the section it is done in moved into the card, and the preparation steps as done, now and to do. The API decides the task (docs/03, section 3.1), so the card and a transition never disagree. The lifecycle keeps only where the event is. A second review (December 2026) found three systems of action on one page (the card, the header's every lawful move and the readiness panel's next actions) and every module still open below the card. Now only the card moves the event forward (the header keeps corrections and exits under More actions), the readiness panel shows the score and its evidence, the card holds only what its task needs, and every section waits under All settings: on a phone the page went from over 6,000 pixels to about 2,300. The owner's own walkthrough (December 2026) found that the card only moved forward: a finished step could be changed only under All settings, which nothing pointed to. The steps are now a list beside the card, each one a click away: a step opens in the editor with the way back at its top, and a locked step says in the list what it needs instead of replacing the editor (a toast was considered and rejected: it disappears, covers the page on a phone and may not be read out). The same walkthrough found the operations room had no picture, chat and Q&A at the bottom of Launch Control while live, and one more link to follow after going live. The room is now the live console, laid out like the consoles of common live-event platforms: what attendees see, with chat, questions and polls as tabs beside it (right after it on a phone), how long the event has been live and the move it needs now. Going live opens it, completing opens the report, and the events list opens a live or completed event there. The watch page gives attendees the same arrangement: chat and questions as tabs beside the picture (after it on a phone), so taking part no longer means scrolling away from the stream.

## Constraint found

The demo refuses stream URLs (stream checks fetch whatever address is entered), so a demo event can never become Ready or Live. Proposal: allow one fixed, allowlisted public test stream in the demo, so the guided path can reach Ready and Live safely. Separate decision.

- The owner's walkthrough (December 2026) also found that a tick looked like an automatic check and vanished from the card. A check is now a person confirming ("Confirmed by Grace, 17:45"), stays in the card to be unticked in place, and asks first only when unticking matters: a critical check of an event that is ready. Once the event has gone live, the checklist is the record of what was confirmed, and locked.
- The same walkthrough found that the time could only be changed under All settings, and that attendees were never told (#8). The time in the header now has a "Change" button that opens the details at the start field; moving the time of an event people have registered for asks first, with "Email them the new time" ticked, and says afterwards how many will get an email.
- Expected attendance was stored and never used (#2): the form now says what it is for, takes only digits, and checks the range on leaving the field; the operations room shows the audience against it with how many registered, and the report shows registered and attended against it.
- A new workspace had nothing to try the stream with (decision D): while an event has no stream, "Try a test stream" sets the deployment's sample video in one click. While it is in use, Launch Control and the operations room say attendees would see a sample video, and going live with it asks first.
