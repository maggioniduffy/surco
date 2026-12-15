# Phase 04: Design foundation

## Goal

Make the design system real in the web app. `docs/design/tokens.css` is wired into Tailwind v4, Instrument Sans is loaded with `next/font`, base styles and the focus ring are set, and the primitives (pill buttons, segmented control) are built per `components.md`. Nothing here is redesigned.

## Read first

- `docs/design/tokens.md`
- `docs/design/tokens.css`
- `docs/design/components.md` (the **Header** and **Actions** sections only)

## Tasks

- [ ] Import `docs/design/tokens.css` into the app's global CSS. Copy it into `apps/web` only if the build can't import from outside the app; if so, note the copy and keep it byte-identical (a check script compares them).
- [ ] Map the tokens to Tailwind v4 `@theme` variables so utilities use the design values (colours, NDVI ramp, type scale, spacing, radii), following `tokens.md`. Don't add colours or sizes that aren't in the tokens.
- [ ] Load Instrument Sans with `next/font/google` (weights/styles per `tokens.md`) and expose it as the CSS variable `tokens.css` expects.
- [ ] Base styles: body background/text, tabular figures for numbers, and the focus ring per `HANDOFF.md` and `tokens.md` (`:focus-visible` only). Add the `prefers-reduced-motion` baseline.
- [ ] Primitives in `apps/web/src/components/ui/`:
  - [ ] Pill button: variants and states exactly as in `components.md` (Actions), 44px minimum target, no "→" glyphs.
  - [ ] Segmented control: roles, arrow-key behaviour and states per `components.md`.
- [ ] A dev-only `/_primitives` page that renders every variant and state, for visual and keyboard checks. Exclude it from production builds.
- [ ] Contrast check of every text/background token pair used (WCAG AA). Report failures to the user; don't silently change tokens.

## Acceptance criteria

- Tailwind utilities resolve to the token values, spot-checked against `tokens.css` in devtools.
- Instrument Sans loads without layout shift (`next/font`) and numbers render with tabular figures.
- The focus ring matches the spec on every primitive, using the keyboard only.
- The primitives behave per `components.md` for keyboard and ARIA. Checked manually and with one testing-library test each.
- No colour, size or font outside the tokens appears in the new code (grep for raw hex values and `px` values outside tokens).
- The check command passes.

## Out of scope

Dashboard components, the map, charts, data fetching.

## Gotchas

- Tailwind v4 `@theme` variable names determine the utility names. Follow the naming in `tokens.md` rather than inventing aliases.
- No shadows, gradients, ALL CAPS or monospace labels (`HANDOFF.md` non-negotiables). Tailwind presets can sneak these in.
- `next/font` produces a hashed family name. Bind it through a CSS variable rather than the literal family name.

## Verified

_(empty)_
