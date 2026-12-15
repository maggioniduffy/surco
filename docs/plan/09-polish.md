# Phase 09: Polish

## Goal

Make Surco portfolio-ready. That means a WCAG AA accessibility audit, performance work (grid payload < 100 KB, good Lighthouse scores), a final visual check of every screen against the reference, and a README with screenshots and a short demo video script.

## Read first

- `docs/design/HANDOFF.md`
- `docs/design/components.md` (a11y and keyboard sections of each component)
- `docs/design/reference/Main.dc.html` (for the visual check only)

## Tasks

- [ ] Accessibility audit (WCAG 2.1 AA):
  - [ ] keyboard-only pass over every flow; focus order and the visible focus ring per the spec;
  - [ ] contrast of every text/UI state;
  - [ ] screen reader pass (Orca on Linux or NVDA): landmarks, labels, live regions for status changes;
  - [ ] `prefers-reduced-motion` respected everywhere;
  - [ ] SeasonChart and WaterBalanceBars get an accessible data table alternative per `components.md`;
  - [ ] automated axe run (Playwright + `@axe-core/playwright`, locally) with zero serious or critical violations;
  - [ ] review only: run UI UX Pro Max accessibility searches and the frontend-design skill, if available, as a checklist. Report findings; don't change the design without asking.
- [ ] Performance:
  - [ ] `/grid` payload < 100 KB for the largest allowed field (compressed). Measure, and adjust only what `grain-field.md` allows (encoding, compression);
  - [ ] Lighthouse (local, production build) on the dashboard; record scores and fix regressions (bundle splitting for MapLibre, font loading, image sizes);
  - [ ] API p95 latency for cached `/grid` and `/observations`, measured and recorded.
- [ ] Visual check: compare every screen and state against `reference/Main.dc.html` (spacing, type, colour, alignment). List the differences, then fix the ones that deviate from the spec. Anything ambiguous goes to the user.
- [ ] Copy pass: every string matches `copy.md`, and the estimate wording is present wherever numbers appear.
- [ ] README: what it does, why (portfolio framing), architecture diagram (link to `00-overview.md`), data sources and licences (Sentinel-2/Copernicus attribution, Open-Meteo non-commercial terms, OpenFreeMap/OpenStreetMap attribution), local setup, the $0 deploy summary, limitations ("estimates, not measurements"), screenshots.
- [ ] Demo video script (60–90 s): draw a field → backfill → scrub dates on the grain map → status headline → water demand → dryness flag vs past seasons. Include a shot list and voiceover lines.
- [ ] Review pass with the design skills `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max` and `ui-ux-pro-max:design`: report the findings, then fix only what departs from `docs/design/`, and ask before any other change.
- [ ] Progress screenshots in `docs/progress/phase-09/`.

## Acceptance criteria

- axe shows zero serious or critical issues, and the manual keyboard and screen reader passes are recorded with notes.
- The compressed `/grid` payload is < 100 KB for the max field size, with the measurement recorded.
- Lighthouse scores are recorded, and accessibility is at or near 100.
- The visual diff list is resolved or explicitly accepted by the user.
- The README is complete, with real screenshots (no sample data) and all attributions.

## Out of scope

New features, redesign, and changes to `docs/design/`.

## Gotchas

- Lighthouse on a dev server is meaningless. Use `next build && next start`.
- Screenshots must come from real data; the handoff forbids shipping sample numbers.
- Map canvases are invisible to screen readers. The text summary and data table carry the information.

## Verified

_(empty: tool versions, measurement conditions)_
