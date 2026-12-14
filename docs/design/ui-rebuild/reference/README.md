# GoLiveBoard — UI rebuild reference v1.1

**Design basis:** source audit `main@c041516f1af6bfba8829396b4a5facd7b6ea0df2`. English UI (en-GB). This is an independent, high-fidelity reference implementation, not a replacement production app. No repository or production data has been changed.

## Open the design

1. Unzip the complete archive, keeping the folder structure.
2. Open `PREVIEW.html` in Chrome, Edge or Safari (self-contained, no CDN or installation). The blue-grey preview toolbar selects page, employee role, event state, exceptional state and Demo. Hide controls to inspect the clean screen; Show preview controls restores them. The default page is Events. The toolbar is design tooling, **not part of the production UI**.
3. `SCREENSHOTS.html` opens the catalogue of all 52 principal desktop/mobile screenshots and 188 mapped reference-state screenshots. Use this when reviewing without JavaScript, or to compare layout states precisely.
4. `prototype/` contains editable HTML, CSS and JavaScript. For an alternative launch, from this directory run `python3 -m http.server 8080` then open `http://localhost:8080`. No build steps, dependencies or external resources. `PREVIEW.html` is bundled from the same source.

## How to use the handoff

Give the full ZIP to Codex or Claude Code. Start with `codex-handoff.md`; use `information-architecture.md`, `design-system/components.md`, `design-system/tokens.json`, `page-specs/`, `coverage-matrix.csv`, and the screenshots as implementation references. The original audit documentation and exact archive are in `evidence/`. Open the original archive to resolve its original relative screenshot links. Existing source bindings, actual application code and tests take precedence over prototype behaviour and example data. Keep original production routes and API calls; **do not paste app.js as production logic**.

## Scope and evidence

- 26 named page reference layouts, 52 base screenshots at 1440×1000 and 390×844, 188 additional source-state mappings and captures (some are deliberately shared/reorganised visual patterns).
- Core interactive simulations: event filtering, readiness checklist and transitions, operator holding/resuming/ending, attendee registration and verification redirect, AI manual merge, poll lifecycle, role restrictions, team invitation/revocation, error retry.
- The reference has synthetic state in browser memory. It does not communicate with backend services, process real credentials, send emails, play real HLS, or execute a production lifecycle change. Reload resets the scenario. The fixture can deliberately force otherwise inaccessible states to demonstrate layout. No secrets are generated.
- **Not a complete functional rewrite:** exact source-control/API parity, all server-side validations (including DST, eligibility, concurrency, privacy, real upload/verification, webhook retries), all permissions and route guards, realtime and media, full accessibility compliance and visual parity with live data are still for implementation and acceptance. See `qa-report.md`, `coverage-matrix.csv`, `future-proposals.md`.
- Screenshots were generated in Chromium using inline source because this test environment blocks direct file and localhost navigation. This means local-browser launch was not directly exercised; the self-contained HTML has no external resources.

## Revision 1.1
Read `REVISION-v1.1.md` first. This supersedes v1.0, with corrected visible UI, per-control proposed mappings, and explicit production verification gates.
