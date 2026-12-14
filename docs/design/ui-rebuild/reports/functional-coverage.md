# Functional coverage of the UI rebuild

The rebuild (design package v1.1, phases P1 to P7, merged into `ui/rebuild`) changed how every page looks. It was
not allowed to change what any page does. This report shows that it did not, control by control.

## The control map

[`control-map.csv`](../control-map.csv) lists the 405 controls of the 26 routes, as audited from the source before
the rebuild began (`current_source`, `binding`). Each row records the phase that rebuilt it (`rebuilt_in`) and the
test that proves it still works (`verified_by`).

| Phase                       | Controls | Rebuilt and verified | Removed (replaced) |
| --------------------------- | -------: | -------------------: | -----------------: |
| P2 shell and Events         |       24 |                   24 |                  0 |
| P3 Launch Control           |      136 |                  134 |                  2 |
| P4 Operations room          |       77 |                   77 |                  0 |
| P5 Attendee                 |       26 |                   26 |                  0 |
| P6 Reports, audit, settings |       79 |                   79 |                  0 |
| P7 Auth and marketing       |       63 |                   63 |                  0 |
| **All 26 routes**           |  **405** |              **403** |              **2** |

P1 (the design system) changed tokens and primitives, not controls, so it has no rows of its own.

The two controls removed belong to Launch Control. Their function moved elsewhere; it was not dropped (README
decisions 22 and 23):

- **GLB-049, All settings.** The rail's Event settings replaced it. Every setting it opened is reachable from the
  rail, from a link (`#audience`, `#event-times`) or from a step. `openSetting()` covers it in 20 unit tests and in
  `e2e/launch-control.spec.ts` and `e2e/keyboard.spec.ts`.
- **GLB-166, the task card's "Readiness n/100" link.** The readiness card above the work now shows the score at
  every stage.

## How each control was verified

- **A test before a change.** When the audit found a control that no test exercised by name, a test was written
  against the old page first. The restyle came after it. These tests are in their own commits ("pin … before the
  Pn restyle"). They cover, among others:
  - an endpoint's description and deletion;
  - removing a member;
  - revoking an invitation;
  - copying secrets and codes;
  - forgot and reset password;
  - joining a workspace;
  - the pending states of sign-in, sign-up and Try the demo;
  - the links of the home page and How it's built.
- **Real labels.** Row entries that matched a test only by an identical label in another feature were rechecked. "Sign in" in a
  password-field test, for example, is not a test of the sign-in page's link. Each now names the test of its own page.
- **Mutation checks.** In each phase, small changes were made to the controls themselves: removing a request,
  sending the wrong body, pointing a link elsewhere, dropping a pending state. Every change had to make a test
  fail:

  | Phase  |  P1 | P2a | P2b | P3a | P3b |  P4 |  P5 |  P6 |  P7 | All       |
  | ------ | --: | --: | --: | --: | --: | --: | --: | --: | --: | --------- |
  | Killed |   9 |  11 |   9 |  10 |   6 |   7 |   4 |  16 |  12 | **84/84** |

- **No weaker assertions.** Where a test had to change, only how it finds an element changed, never what it asserts.
  [`layout-tests.md`](../layout-tests.md) lists each such change in the end-to-end tests. Each phase's pull request
  names its changes to unit tests: for example, the watch page is now found as a `data-room` (P5), and the report's
  tests find a section by its region (P6).
- **Unchanged behaviour.** No API, permission, lifecycle rule, data model or security control changed. The page
  specs' "Implementation requirement" kept every URL, condition, field, handler, request, message and role check.
  Where the package drew something the product does not do, the product won and the difference is recorded:
  - decisions 1, 4, 17 and 18: no counts or thresholds the data does not give;
  - decisions 39 and 43: no buttons for features that do not exist.

## The suites at the end of P7

- Unit and component tests (Vitest): 83 files, **695 passed**. There were 676 before P6.
- End-to-end tests (Playwright, against the production images on the local stack, after a demo reset):
  **65 passed, 7 skipped, 0 failed**. The 7 skipped are `e2e/deployed.spec.ts`, which runs only against the
  deployed site.
- Accessibility: axe found no WCAG 2.2 AA violation on the pages with or without a session. It caught one during P7:
  a link inside a sentence was told apart from the text by colour alone. Links in sentences are now underlined.
- CI on every phase's pull request: quality, unit, integration, infrastructure, security, both images, e2e on amd64,
  and Lighthouse on the public event page (script budget 150 kB, NFR-3).
