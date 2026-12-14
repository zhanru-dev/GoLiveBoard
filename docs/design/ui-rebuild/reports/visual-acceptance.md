# Visual acceptance of the UI rebuild

Each route was compared with the package's screenshots (`screenshots/desktop`, `screenshots/mobile`,
`screenshots/states`) at 1440 × 1000, and on the local stack at 390 × 844 and 320 × 640:

- every page has its layout, type, colour, spacing and components;
- no page scrolls sideways at any of the three sizes;
- where the result differs from the package, the difference is a recorded decision in the [README](../README.md).

The screenshots were taken from the production images (`npm run stack:up`). They were reviewed during each phase
and are not committed. They were taken as these users:

- the demo's Manager;
- a new Owner, for Team, Account security and Integrations;
- a platform admin, for Invite codes (`PLATFORM_ADMIN_EMAIL` was set for the local stack only);
- a visitor, for the public, attendee and sign-in pages.

| Route                                       | Phase | Result | Differences (decisions)                                                                                   |
| ------------------------------------------- | ----- | ------ | --------------------------------------------------------------------------------------------------------- |
| App shell (navigation, top bar, demo guide) | P2a   | Match  | Guide in a drawer (12, 13); Menu at 850 px and below (14); button names (15, 16)                          |
| `/events`                                   | P2b   | Match  | No counts (1, 18); Live now only from live events (17); filters behind a button on a phone (20)           |
| `/events/new`                               | P2b   | Match  | Production wording (19); real section names (21)                                                          |
| `/events/:id` Launch Control                | P3a/b | Match  | The package's rail and readiness card (22, 23); wording (24); the folded rail on a phone (25, 26); 27, 28 |
| `/events/:id/live` operations room          | P4    | Match  | A room of its own (29); heading (30); figures and order on a phone (31); the picture panel (32); End (6)  |
| `/e/:slug` public event                     | P5    | Match  | The mark, without sign-in links (33); no organiser line (34)                                              |
| `/e/:slug/verify`, `/reminders/unsubscribe` | P5    | Match  | Cards in the middle (35)                                                                                  |
| `/demo-inbox`                               | P5    | Match  | (35)                                                                                                      |
| `/e/:slug/watch`                            | P5    | Match  | Dark room the whole width, no time line (36)                                                              |
| `/reports`, `/events/:id/report`            | P6    | Match  | Production sections and wording (37, 38); tabular digits (41)                                             |
| `/audit`, `/events/:id/audit`               | P6    | Match  | (37)                                                                                                      |
| `/settings/team`                            | P6    | Match  | No Sign out devices or Change role buttons (39); name and email in columns (40)                           |
| `/settings/account`                         | P6    | Match  | Your details kept (40)                                                                                    |
| `/settings/integrations`                    | P6    | Match  | No Save preferences or Details (39)                                                                       |
| `/admin/invites`                            | P6    | Match  | Production name "Invite codes" (38)                                                                       |
| `/help`                                     | P6    | Match  | It filters as one types, no Search button (39)                                                            |
| `/sign-in`, `/sign-up`                      | P7    | Match  | The product's own panel copy (42); no Try the demo in the header (43); form foot (44)                     |
| `/forgot-password`, `/reset-password`       | P7    | Match  | (42, 44)                                                                                                  |
| `/request-invite`, `/invitations/accept`    | P7    | Match  | (42, 44)                                                                                                  |
| `/`                                         | P7    | Match  | All content kept, dark preview card (45)                                                                  |
| `/how-its-built`                            | P7    | Match  | All technical content kept (45)                                                                           |

Across every page:

- the logo, Geist and en-GB dates stay (decision 5);
- the field border is darker than the package's, for 3:1 contrast (decision 9);
- production wording wins wherever the package names the same control differently (decision 7).

The states the package draws for each route were also checked. These include the empty, error, read-only (Analyst)
and denied states, every lifecycle state of Launch Control, live, hold and backup in the operations room, the
two-step sign-in, the invitation states, and the watch page waiting, on air and ended.
