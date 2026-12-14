# UI rebuild (design package v1.1)

The design reference is in [`reference/`](reference/): ChatGPT's package _GoLiveBoard UI Rebuild v1.1_, copied
verbatim (Prettier leaves it alone). Start with [`reference/REVISION-v1.1.md`](reference/REVISION-v1.1.md), then
[`reference/codex-handoff.md`](reference/codex-handoff.md). Open [`reference/PREVIEW.html`](reference/PREVIEW.html)
in a browser to see it. Its screenshots (38 MB) are not copied; they stay with the package.

**What decides what.** The code and its tests decide behaviour; the package decides layout, type, colour,
spacing and components. Where they disagree, the behaviour stays and the difference is recorded here.

## How it is delivered

- `ui/rebuild` is the integration branch, cut from `main` at `c041516` (the package's audit baseline: no code has
  changed since). Each phase is a pull request into it; CI runs on every pull request (`ci.yml`: `pull_request`).
- Nothing reaches `main`, and so nothing is deployed, until the owner approves: a merge to `main` deploys.
- Each phase: its controls rebuilt, its tests run (unit, the affected end-to-end specs, accessibility), and
  screenshots of the local stack at 1440 × 1000, 390 × 844 and 320 × 640 compared with the reference.
- Compared: tokens, spacing, layout, responsive behaviour and hierarchy. Not compared pixel by pixel: the
  reference was drawn without Geist and with the browser's US date widgets; production keeps Geist, its own
  logo and its en-GB formatting.

## Phases

| Phase                       | Pages                                                                        | Controls | Named in a test | Component tested, control not named | No test |
| --------------------------- | ---------------------------------------------------------------------------- | -------- | --------------- | ----------------------------------- | ------- |
| P1 Design system            | tokens, primitives (no controls of its own)                                  | 0        |                 |                                     |         |
| P2 shell and Events         | events, new                                                                  | 24       | 18              | 3                                   | 3       |
| P3 Launch Control           | control                                                                      | 136      | 85              | 17                                  | 34      |
| P4 Operations room          | ops                                                                          | 77       | 44              | 19                                  | 14      |
| P5 Attendee                 | inbox, public, unsubscribe, verify, watch                                    | 26       | 11              | 11                                  | 4       |
| P6 Reports, audit, settings | account, admin, audit, eventaudit, help, integrations, report, reports, team | 79       | 46              | 24                                  | 9       |
| P7 Auth and marketing       | accept, forgot, home, how, request, reset, signin, signup                    | 63       | 41              | 11                                  | 11      |
| **Total**                   | 26 routes                                                                    | **405**  | **245**         | **85**                              | **75**  |

The table is the audit before the rebuild began. Once all phases were merged, every control is rebuilt and verified
or replaced:

- [Functional coverage](reports/functional-coverage.md): the control map's 405 rows, the tests written before each
  change, and the 84 mutants killed.
- [Visual acceptance](reports/visual-acceptance.md): each route against the package's screenshots at 1440, 390 and
  320 px, with the decisions behind every difference.
- [Known issues](reports/known-issues.md): what was not checked, the flakes seen, the differences kept on purpose,
  and what remains (merging into `main` and deploying, both waiting for the owner).

## The control map

[`control-map.csv`](control-map.csv) has one row per control of the package's `control-inventory.csv` (same
`GLB-` IDs), mapped to the current code in Phase 0 by [`tools/map_controls.py`](tools/map_controls.py)
(`python3 tools/map_controls.py <package> <repo> control-map.csv`; re-run it after a phase moves code):

- `current_source`: the file and line of the control today. All 405 were confirmed at `c041516`: the
  binding is within 15 lines of the line the package names.
- `unit_tests`, `e2e_tests`: tests that use the control's label. For generic labels (Input, Cancel, Delete…) only
  the component's own tests and its feature folder count. A match means a test touches the label, **not** that
  the control is verified.
- `component_tests`: tests that import the control's component.
- `status`: _label exercised by tests_, _component tested, this control not by name: add an assertion_, or _no
  test found: add one in its phase_.
- `rebuilt_in`, `verified_by`: empty until a phase rebuilds the control and a named test, run, proves it. Only
  then is a control done.

Before a phase changes a control with no test, it adds one against the current UI and sees it pass, so the
rebuild is checked against the old behaviour, not against itself.

## Decisions taken before Phase 1

From the review of v1.0 and v1.1 (the owner's rule: do what is recommended, leave out what is not):

1. Events shows no aggregate counts: the list is paginated by cursor, so a count would be of the loaded page only.
2. The demo indicator keeps the exact reset time ("03:00 UK"); the schedule itself is unchanged.
3. Event navigation keeps each tab's explanation, and the Report tab's reason ("Once the event has ended") stays
   visible on phones and to the keyboard.
4. No fixed readiness threshold: readiness is decided by the server's hard blockers and the lifecycle.
5. The production logo, Geist and en-GB dates stay.
6. In the operations room on a phone, ending the event is set apart from the other controls (the reference puts
   End event beside Switch to backup).
7. Production wording wins over the reference's where they name the same control ("Show the holding slate", not
   "Show holding image"; "Turn the sound on", not "Unmute preview").
8. At 320 px the event tabs scroll sideways rather than wrap onto two lines.

Taken in P1 (design system):

9. The field border is `#7d8c9d` (3.4:1 against white, 3.2:1 on the canvas), not the package's `#b9c5d2`
   (1.75:1): WCAG 1.4.11 asks 3:1 of what identifies a field, and `tokens.test.ts` checks it. Every other colour
   of the package passes as given.
10. Event status pills follow the package: a dot and the word; Completed green, Cancelled red, Live on a soft red
    with the dot pulsing (only when motion is allowed). Before, Live was filled broadcast red and Completed and
    Cancelled grey.
11. A `danger` button variant (filled red) is added for confirmations that cannot be undone; each phase applies it
    to its own dialogs. `destructive` stays an outlined red button.

Taken in P2a (the shell):

12. The demo guide opens on demand, in a drawer, from Demo guide in the top bar or Guide in the Events page's demo
    notice; it no longer takes a column beside every page. Its ticks are recorded by the pages, so nothing is lost
    while it is closed. The first-use report's rule (#113) that the next step stays one tap away on a phone is kept:
    the Events page's notice shows it, as before the guide's folded summary did.
13. The full demo sentence ("A shared demo workspace: others see your changes. Resets daily at 03:00 UK time.") moves
    from a banner on every page to the Events page's notice; every page keeps the short mark "Demo · 03:00 UK", with
    the whole sentence for screen readers.
14. At 850 px and below the navigation waits behind Menu on every page, not only an event's (the package's shell).
15. The switch-workspace and user buttons hold only the name (WCAG 2.5.3, as before); the initials and the line
    under the name sit outside the button, which still covers the whole box.
16. "Help and features" keeps its name (production wording). "Account security" joins the navigation outside the
    demo, as the user's menu's Account link already did.

Taken in P2b (Events and New event):

17. The priority row shows only events the API returns as live (`GET /events?status=LIVE&limit=5`), whatever the list
    is filtered to, as "Live now" with Open operations room. The package's "Needs your attention" for a Configuring
    event is left out: nothing in the data says which one needs attention (as decision 4). In the demo, the notice's
    next step already points at the event to prepare.
18. "All events" says how many are loaded ("17 shown", "25 shown, more to load"), never a total; Load more keeps the
    API's cursor.
19. Production wording stays for named controls (decision 7): Search titles, Starting from, Until, Search (not Search,
    Starts from, Starts to, Apply); the page is "New event" and its button "Create event" (not "Create event" and
    "Create draft"). Added from the package: the title placeholder, Clear, Clear filters when nothing matches, Cancel
    and All events on New event.
20. On a phone the filters stay behind Search and filter (the first-use report, December 2026), where the package
    shows them open; the table scrolls sideways inside its panel, as the package's does.
21. The New event side panel names Launch Control's real sections (who can register, the stream, the holding slate,
    the checklist), not the package's "video link" and "waiting image".

Taken in P3a (Launch Control's frame; asked and agreed with the owner, 14 December 2026):

22. The package's rail replaces All settings: Preparation (the API's steps, as before) and then Event settings
    (Registration, Video and Waiting image when they are not a step; Checklist, Audience, Interaction, Event details,
    Event timeline). One opens at a time in the editor beside the rail, with Back to what to do now; a link such as
    `#audience` or `#event-times` opens it there, and one to a step's form opens the step. While the event is live,
    Interaction is a link to the operations room, as before.
23. The readiness card sits above the work at every stage: the score, its criteria behind Scoring details at every
    size (they were always open on wide, tall screens), how many checks block, where the event stands (from its
    status and its blockers; no score threshold, decision 4), and the current task's move, which left the task card.
    Focus still moves to the next task after that move. The task card's "Readiness n/100" link is gone.
24. Production wording stays (decision 7): "What to do now" heads the current task (not "Step 2 / 5"), the API's step
    titles name the rail's rows (longer than the package's, so they wrap), "blocking checks" not "hard blockers".
25. On a phone the rail stays one folded line, which can say what a locked step needs, rather than the package's Jump
    to section list; the line names an open setting. The card's score and standing sit side by side at every size,
    so the move stays in the first view at 320 x 640 with a long title.
26. The event timeline moved from the header to the rail; the header's phone toggle is now "Event pages".
27. Fixed on the way (P2a): the switch-workspace and user buttons showed no focus ring; the keyboard test found it
    once a Tab path crossed the sidebar.

Taken in P3b (Launch Control's sections):

28. Each section sits in the editor's panel without a box of its own; its title is an H2 of the type scale. Every
    form ends with the package's foot: a rule, the buttons on the right, the main one last (Check now, then Save and
    check link). Explanations that open in place (Where do I get this link?, the privacy notice version, the test
    streams) are bordered boxes. The task card and an opened step use the same panel. The section titles keep their
    production names (Details, not Event details, inside the panel).

Taken in P4 (the operations room):

29. The room is a room of its own, as the package draws it: the whole width, dark, without the workspace's sidebar
    and top bar (app-shell.tsx, `isRoom`), with its own bar: the mark, Launch Control, the demo's mark and guide,
    Public page (a new tab) and Exit room. The event's tabs are not in the room; Report and Audit trail are a click
    away from Launch Control.
30. The heading is the event's title, with "Operations room · its start" under it; its accessible name stays
    "Operations room: title". The status, ON AIR, the time live, the connection and the main move sit on the
    right.
31. The figures run across the top on a wide screen (Watching now, Peak concurrent, Expected attendance, Open
    incidents); the stream's state and the chat and question rates are in "Stream & connection" and "Audience
    activity" under the picture. On a phone the order stays the owner's walkthrough's: the picture, then chat,
    questions and polls, then the figures; only the wide layout moves the figures up.
32. The picture is a panel, with the holding slate's and the backup's switches under it. Ending the event stays
    the room's main move in its header, apart from those switches (decision 6). Production wording stays ("What
    attendees see", "Show the holding slate", "Turn the sound on", "Complete event early").

Taken in P5 (the attendee pages):

33. The public pages carry the mark (a link home) at the top, without the package's How it's built, Sign in and Try
    the demo: attendees are the organiser's guests, not GoLiveBoard's customers.
34. The event page is the package's two columns: the event (its public status as a pill, the title, the time, the
    description, an "Online event" note) and beside it registration in a card. There is no organiser line: the
    public event does not carry the workspace's name. The privacy notice stays readable in full before the box is
    ticked (FR-AD-6), and the production wording stays (Name, "I have read the privacy notice and agree to it",
    Register).
35. Confirming a registration and stopping reminders are cards in the middle; the demo inbox has the package's
    heading, its messages in cards.
36. The watch page is a dark room the whole width with its own bar (the mark, Event information, the status), as the
    operations room is. It has no "Northwind Events · time" line: the watch information carries neither.

Taken in P6 (reports, audit, settings, help):

37. These pages share two pieces: a page header (the title, what the page is for, its main action) and a panel
    (a white card with its title in a bar, named by that title as a region; tables and lists run to its edges).
    An event's report and audit trail have Launch Control's head: All events, the event's title, its status and
    the event's pages. Their headings keep their names ("Report: title", "Audit trail: title").
38. Production wording stays where the package words it otherwise: Show (not Apply range), Download CSV (not
    Export CSV), Search, Revoke, Remove, Delete, Send again, Approve and email a code, Decline; "Help and
    features" and "Invite codes" keep the navigation's names. Production sections stay too: the report keeps
    Registration, Audience, Interaction, Incidents and Polls, and the overview In total, By month and Events.
39. Controls the package draws but the product does not have are not added: Sign out devices and Change role
    buttons on the team (the role is changed in its own select), Invite member and Add endpoint buttons in the
    header (the forms are on the page), Save preferences for personal data in webhooks (it is saved when ticked),
    a Search button for help (it filters as one types), Details for a delivery.
40. The team lists name and email in their own columns (the package puts the email under the name) so that each
    cell keeps its name for assistive technology; the initials beside the name are hidden from it. Account security
    also shows the name and email ("Your details"), which the package leaves out.
41. Figures use the interface font's tabular digits, as in the package, not the monospaced one; the charts'
    "Show the figures" is the package's disclosure, in the operations room too.

Taken in P7 (signing in and the site):

42. Signing in, signing up, the password reset, the invite request and joining a workspace share the package's frame:
    the site's header, then one card with the product on a dark panel and the form beside it (a short band above the
    form on a phone). The panel keeps the product's own words ("Every launch scored, every incident caught.") rather
    than the package's sample copy, as the handoff asks of real copy.
43. The header of these pages has How it's built and Sign in but not the package's Try the demo: the sign-in page
    offers the demo itself, under the form as the package draws it ("Explore the shared demo"), and two buttons of
    the same name on one page would be ambiguous. The demo block keeps "Just looking?" and what the demo shares and
    resets.
44. Forms end with the package's foot (a rule, the button on the right, full width on a phone); "Forgotten your
    password?" sits under the password, and "New to GoLiveBoard? Create an account" under the foot. Links inside a
    sentence are underlined (WCAG 1.4.1, axe link-in-text-block). The page that emails a reset link gains the
    package's Back to sign in.
45. The home page and How it's built keep all their content, as the page specs ask ("use real product text"; "retain
    all actual technical sections ... not the abbreviated sample copy"): the interactive Launch Control preview, the
    lifecycle, the six features, the figures, decisions, release path, evidence and limits. They take the package's
    header, eyebrows, type and cards; the preview is the package's dark card, its score a figure and a bar instead of
    a ring, still moving from 72 to 98 when the critical check is ticked. The production wording stays (Create
    account, Email me a reset link, Set new password, Ask for a code, Create account and join, Join workspace).

## Layout tests

[`layout-tests.md`](layout-tests.md) lists the end-to-end tests whose assertions depend on layout, and the rule
for changing them.
