# Layout assertions the rebuild must keep

Every end-to-end test whose assertions depend on the viewport, an element's position, or overflow (found by
[`tools/layout_tests.py`](tools/layout_tests.py) in Phase 0: `setViewportSize`, `boundingBox`, `toBeInViewport`, `scrollWidth`, `scrollY`,
`innerHeight`, `clientWidth`, or a `test.use` viewport). Several record decisions accepted in earlier reviews
(#113, #115, #118: first views at 320 × 640).

**Rule.** A behaviour assertion (what a control does, what a person can reach, what is refused) never changes.
A layout assertion may be re-targeted to the new design only when the design moves the element on purpose, and
then it keeps or strengthens its intent: whatever had to be in the first view still is, whatever could not overflow
still cannot. Each change is listed below with the old and new assertion and the reason, in the phase that makes it.

| Test                                                                                                                                               | Viewports                             | Layout checks                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| `e2e/launch-control.spec.ts:41` preparation shows the score, event destinations and a keyboard path to other actions                               | 390x844                               | setViewportSize                                                                 |
| `e2e/launch-control.spec.ts:232` a Manager prepares an event in Launch Control until only the stream blocks it                                     | 1280x800, 320x640, 390x844            | setViewportSize, toBeInViewport, scrollY                                        |
| `e2e/launch-control.spec.ts:416` on a phone, Launch Control shows the task, not every setting                                                      | 390x844                               | setViewportSize, toBeInViewport, scrollWidth                                    |
| `e2e/launch-control.spec.ts:447` the steps and the card keep their place from one step to the next                                                 | 1366x900                              | setViewportSize, boundingBox                                                    |
| `e2e/layout.spec.ts:195` on a phone, an event's pages keep the navigation out of the way                                                           | 1280x900 (describe), 320x640, 390x844 | setViewportSize                                                                 |
| `e2e/layout.spec.ts:225` pages without a session                                                                                                   | 320x640, 320x640 (describe)           | -                                                                               |
| `e2e/layout.spec.ts:250` pages of the signed-in app                                                                                                | 320x640 (describe)                    | -                                                                               |
| `e2e/layout.spec.ts:313` the folded steps shorten their line rather than widen the page                                                            | 240x640, 320x640 (describe)           | setViewportSize                                                                 |
| `e2e/layout.spec.ts:332` the watch page, for an attendee                                                                                           | 320x640, 320x640 (describe)           | -                                                                               |
| `e2e/live.spec.ts:220` the chat log follows new messages, and keeps the place of someone reading back (the owner's walkthrough, December 2026)     | -                                     | toBeInViewport                                                                  |
| `e2e/live.spec.ts:422` the watch page puts chat and questions beside the picture, and below it on a phone (the owner's walkthrough, December 2026) | 1440x900, 390x844                     | setViewportSize, boundingBox, toBeInViewport                                    |
| `e2e/operations.spec.ts:44` the operations room puts chat, questions and polls beside what attendees see                                           | 1440x900, 390x844                     | setViewportSize, boundingBox                                                    |
| `e2e/smoke.spec.ts:237` on a phone, the demo puts the event to prepare in the first view                                                           | 390x844                               | setViewportSize, toBeInViewport                                                 |
| `e2e/smoke.spec.ts:313` at 320 x 640, a new draft's title, score summary and Start configuring share the first view                                | 320x640                               | setViewportSize, boundingBox, toBeInViewport, scrollWidth, scrollY, clientWidth |

## Changes

| Phase | Test                                                                                                         | Old assertion     | New assertion                     | Why                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------ | ----------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| P2a   | `smoke.spec.ts`: at 320 x 640, a new draft's title, score summary and Start configuring share the first view | (none on the bar) | the top bar is at most 64 px high | Added, stricter: CI caught the bar growing to 133 px on a short page (the grid's rows shared the spare height). |
| P2b   | the 13 `getByRole("heading", { name: "Events" })` in seven specs                                             | substring match   | `exact: true`                     | Stricter: the panel's new heading "All events" also contains "Events". Nothing else changed.                    |
