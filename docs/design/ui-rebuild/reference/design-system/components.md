# Design system — Broadcast Operations

Source of truth for visual values: `prototype/ui.css`; machine-readable semantic subset in `tokens.json`. Production may map to current Tailwind/shadcn primitives; do not import the prototype renderer. Retain existing Geist and Geist Mono local fonts; preview uses fallback when Geist isn't installed (no font files bundled). Inline SVG icons are reference icons; use existing icon library equivalents at 18px with consistent 1.65–2px stroke. Keep actual product logo if the new mark is not approved; the waveform mark here is a proposed visual identity, not a requirement to replace favicon/assets without review.

| Primitive | Specification | Behaviour |
|---|---|---|
| Type | H1 32/36.8px, H2 20/26px, H3 15/21px, body 14/21.7px, metadata 12px, eyebrow 10px upper case with 1.6px tracking | Mobile H1 27px; large landing type responsive 40–76px. Numbers tabular. Ensure readable density; no truncating essential copy. |
| Grid | 4px spacing foundation; standard 8/12/16/24/32, section 24; canvas max 1500px, wide live 1760px | Primary content at desktop 32px, medium 24px, mobile 14–18px. Minmax(0,1fr) to contain wide children. |
| Surface | Canvas #F4F6F8, surface #FFFFFF, line #DBE2E9, 8px radius | Prefer borders not stacked shadows. Large shadow reserved for marketing example or modal. |
| Buttons | 38px min-height desktop, 44px mobile default, 7px radius, 8px 13px padding, 630 weight. Primary filled, secondary bordered, ghost transparent, destructive text or filled confirmation | Hover, focus, disabled, busy. Use accessible names for icon-only buttons. Disabled must show reason near control. |
| Form field | Label 14px semibold, input 39px minimum, 6px radius, 9px 11px padding, border #B9C5D2; helper 12px | Preserve existing labels/IDs, input types, validation, error association, async pending state. Mobile field spacing supports touch and keyboard. |
| Badge/status | 11px/700, 3px 8px padding, 5px radius, text + dot | Ready/success, warning/blocked, on air/danger; never colour alone. Readiness summary is not just status badge. |
| Notice | Border + 3px semantic leading edge, 13px 16px padding, icon and explanation | `role=status` for non-critical info, alert for errors, preserve previous content on retry when existing logic supports it. |
| Sidebar/topbar | 224px, 64px minimum header, 32px brand mark | At ≤850 sidebar becomes Menu. Keep keyboard menu semantics and workspace switch context. |
| Table/filter | Header 11px upper case, body 13px, 12px 16px cell padding; horizontal region scroll where needed | Preserve keyboard access, accessible scope, columns, pagination/cursors, empty and error states. Mobile scroll hint. |
| Tabs | 2px active underline, 12px vertical padding, gap 22px, overflow scroll | Production use existing keyboard PanelTabs semantics and arrow navigation. Preview uses buttons with pressed state (not full WAI-ARIA tab pattern). |
| Dialog | 490px max width, 24px padding, 12px radius, viewport-safe scroll; dim backdrop | Native preview dialog; production preserve focus trap, focus restoration, ESC, pending, cancellation and error. Use danger fill only for consequence-bearing action. |
| Readiness | Score 48px, linear 6px progress, explicit blockers, task label; 258px desktop task rail | At ≤850 collapse rail to a labelled select. Keep existing score calculation, current task and selected task independent. |
| Video & interaction | Dark console, player 16:9, minmax(0,1.7fr) + minmax(320px,1fr), clear source, status, controls; conversation scroll area | At ≤850 single column; avoid fake quality metrics. Preserve live HLS and websocket player hooks, focus and reconnect state. Use actual waiting image when provided. |
| Charts | No decoration, consistent accent, meaningful axes and labels, text data view | Use existing data, actual units, denominators and accessible equivalents. Static SVG only demonstrates desired styling; retain real data/chart semantics. |
| Empty/loading/error | Distinct empty message and useful recovery; loading placeholder, failure with retry and denial with explanation | No invented data, no false success. Keep actual global error and not-found boundaries. |

## Themes
Light workspace and editorial public/identity; dark operator/watch uses scoped tokens, not a global theme change. Dark canvas #101923, surface #182531, line #334656, ink #F0F4F8, muted #A8B7C6, action #A9BAFF. On air uses a red status tag, holding uses warning; do not equate holding with ended. The production UI should retain appropriate colour contrast and current accessibility tests. WCAG 2.2 AA is a target, not certified by this design package.

## v1.1 responsive constraints
Keep existing production brand and real font/locale. Desktop event tabs include explanatory sublabels. Mobile can hide enabled descriptions, but disabled reason remains visible and accessible. At 320×640 retain first-viewport critical controls and accessible DOM order. See REVISION-v1.1.md.
