# Information architecture & navigation

Design direction: Broadcast Operations. Distinguish the organisation workspace, one event, live operator console and one public attendee event. Keep the original URLs/deep-link behaviour. The prototype uses hash names only for offline preview, not for production routing.

| Context | Navigation | Layout |
|---|---|---|
| Public product | Home → How it’s built / sign-in / demo / workspace creation | White, editorial product narrative; show the actual readiness workflow rather than unrelated marketing metrics |
| Employee identity | Sign-in, sign-up, forgot/reset, request/accept invitation | One focused form, quiet brand context; single column on small screens; challenge/validation and secure next handled by current services |
| Workspace | Events → Reports / Audit trail; Team / Account security / Integrations; Help; platform admin separately gated | 224px sidebar at ≥1151, 196px at 851–1150, mobile menu at ≤850. No extra Dashboard. No Events count cards or global totals inferred from paginated data; preserve pagination |
| Event preparation | Event context + Launch Control / Operations room / Public page / Report / Audit | One readiness decision summary, five-step preparation rail, direct section directory (Audience, Interaction, Details, Timeline). Mobile section selector keeps current task accessible. Keep existing anchors and deep links |
| Live operator | Return to preparation/event list, public event link; control/preview and interaction workspace | Independent dark full-width room, no persistent sidebar, on-air and holding states distinct, key actions near video. Preserve condition-dependent event routing |
| Attendee | Public event → email confirm → public event → watch; reminder unsubscribe; browser demo inbox | Separate identity; public event editorial + registration, watch video first with interaction panel. Mobile stack, not an employee dashboard |
| Reports & audit | Workspace aggregate and event-specific context | Summary metrics with exact meanings, chart and equal data table, filter/export. Audit immutable; original scope and cursor semantics |

## Lifecycle and roles

Authoritative transitions: DRAFT→CONFIGURING; DRAFT/CONFIGURING/READY→CANCELLED; CONFIGURING→READY; READY→CONFIGURING/LIVE; LIVE→COMPLETED; COMPLETED/CANCELLED→ARCHIVED. State and score are separate. Server controls time and eligibility. Analyst read-only/export, Manager organise/operate, Owner additionally administers team/integration/privacy, independent platform admin only for platform admission; moderator is duty, not role. Attendee session is event-specific. No automatic scheduled start or automatic stop of external encoder.

## Interaction principles

1. Show current task and reason before secondary settings; all original setting areas stay reachable. Preserve selected section independently from current task, form data and validation on error.
2. Put danger actions behind confirmation with consequences. Success only after server response. Disabled actions explain cause; production permissions still enforced server-side.
3. Keep exact daily 03:00 UK-time reset warning visible where relevant, guide on demand; do not add persistent third column or confuse shared demo with private workspace. Existing demo reset and inbox logic remain.
4. Mobile: direct section chooser, full-width tasks, independently scrollable dense data tables, labelled navigation, accessible controls. Consider keyboard and sticky composer only if it does not obstruct video or inputs.
5. All production copy in natural British English; preserve exact business terms. Do not adopt fictitious sample names, times, counts or URLs.

See original `evidence/user-journeys.md` and `page-specs/` for state and function details.
