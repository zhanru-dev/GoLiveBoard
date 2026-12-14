# Known issues after the UI rebuild

None of these blocks merging `ui/rebuild` into `main`. Each says what is known and what would close it.

## Not checked visually on the local stack

- **An endpoint's row and its deliveries (Integrations).** The local stack refused the test endpoint's URL: the API
  accepts only addresses on the public internet. So the row and the deliveries table were seen only with no
  endpoint. Their markup and behaviour are covered by unit tests, and they use the same panel and pills as the pages
  that were checked. To close: look at Integrations on the deployed site with a real endpoint.
- **Invite codes with waiting requests.** The request made for the screenshots did not show as waiting. The API
  answers every request with 202, so the reason was not visible, and it was not looked into further. The page was seen
  with no requests waiting and with a code. Unit tests cover waiting and answered requests.

## Tests

- **A timing flake in the unit suite.** Once, in a full run on the Mac, three Launch Control tests of "a change of
  time" timed out. The machine was loaded at the time. Run alone, and in the next full run, they passed. CI did not
  show it. If it comes back: give those tests' waits a longer timeout, or find the slow step.
- **`e2e/operations.spec.ts`** failed twice on CI for the same reason: it measured the room before the layout had
  settled after a resize. The phone order was fixed in P4. The desk reaching the screen's bottom was fixed in P7: it
  measured 703 px at 1366 x 768 while the desk was still fitting itself. Both now poll until the layout settles; the
  bounds asserted are unchanged.

## Differences kept on purpose

- **Controls the product does not have.** The package draws some controls that do not exist in the product (decision
  39). They are not added, because each would need an API and behaviour of its own:
  - signing out a member's devices;
  - a separate Change role button;
  - Save preferences for personal data in webhooks;
  - a delivery's Details;
  - Invite member and Add endpoint buttons in the header.

  Signing out a member's devices would be a real feature, worth its own issue.

- **No Try the demo in the sign-in pages' header** (decision 43). The sign-in page offers the demo under the form. This
  keeps the deployed smoke tests unambiguous.
- **Wide tables on a phone** scroll sideways inside their card rather than turning into cards (decision 20). These are
  the team, audit trail, invite codes and the reports' events. The tables are labelled regions that the keyboard can
  reach.

## What remains to do

- **Merge `ui/rebuild` into `main`, and deploy.** Both wait for the owner's go-ahead. Merging deploys the site
  automatically. The deployed smoke tests (`e2e/deployed.spec.ts`) then run against the live site, and a failure rolls
  the deploy back.
- **Look at the deployed site.** After the deploy, at 1440, 390 and 320, with the demo, and with a real live stream in
  the operations room and the watch page.
