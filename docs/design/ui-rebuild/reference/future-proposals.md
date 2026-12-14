# Unapproved proposals / remaining production implementation decisions

- Proposed waveform logo is a design direction; do not require a brand replacement until confirmed. No product imagery, playback hosting, customer claims or new analytics fields added.
- Events prioritisation and status counts are derived from example list data. If actual list pagination prevents reliable counts, keep counts scoped to returned data or omit, and discuss a backend aggregate separately. No new API is authorised.
- Full-width operations workspace and mobile section select are layout changes. Preserve original focus, route anchors, navigation, Demo guidance and state in actual implementation.
- The independent prototype intentionally simplifies data and state: single sample workspace, limited event fixtures, synthetic report aggregates, no real session state, no actual time-zone conversion, no real media, no realtime or provider calls, no permission/security guarantee. Rebind all controls to existing mechanisms; don't ship the simulation.
- Auth, platform admin, Webhook and email form variants illustrate hierarchy and feedback; use current production content and conditions including all actual controls, fields, one-time secrets and error codes. No business logic change authorised.
