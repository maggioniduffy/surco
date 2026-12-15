# Phase 04: Design foundation

## Goal

Make the design system real in the web app. `docs/design/tokens.css` is wired into Tailwind v4, Instrument Sans is loaded with `next/font`, base styles and the focus ring are set, and the primitives (pill buttons, segmented control) are built per `components.md`. Nothing here is redesigned.

## Read first

- `docs/design/tokens.md`
- `docs/design/tokens.css`
- `docs/design/components.md` (the **Header**, **SeasonChart** segmented control and **Actions** sections)

## Tasks

- [x] Import `docs/design/tokens.css` into the app's global CSS. Copy it into `apps/web` only if the build can't import from outside the app; if so, note the copy and keep it byte-identical (a check script compares them).
- [x] Map the tokens to Tailwind v4 `@theme` variables so utilities use the design values (colours, NDVI ramp, type scale, spacing, radii), following `tokens.md`. Don't add colours or sizes that aren't in the tokens.
- [x] Load Instrument Sans with `next/font/google` (weights/styles per `tokens.md`) and expose it as the CSS variable `tokens.css` expects.
- [x] Base styles: body background/text, tabular figures for numbers, and the focus ring per `HANDOFF.md` and `tokens.md` (`:focus-visible` only). Add the `prefers-reduced-motion` baseline.
- [x] Primitives in `apps/web/components/ui/`:
  - [x] Pill button: variants and states exactly as in `components.md` (Actions), 44px minimum target, no "→" glyphs.
  - [x] Segmented control: roles, arrow-key behaviour and states per `components.md`.
- [x] A dev-only `/_primitives` page that renders every variant and state, for visual and keyboard checks. Exclude it from production builds.
- [x] Contrast check of every text/background token pair used (WCAG AA). Report failures to the user; don't silently change tokens.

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

- 2026-12-15 — [Next.js font axes](https://nextjs.org/docs/app/api-reference/components/font#axes) include weight by default. Requesting `wdth` adds width. [Instrument Sans metadata](https://github.com/google/fonts/blob/main/ofl/instrumentsans/METADATA.pb) specifies width 75–100 and weight 400–700.
- 2026-12-15 — [Tailwind theme namespaces](https://tailwindcss.com/docs/theme#overriding-the-default-theme) support wildcard resets such as `--color-*: initial`. A reset import precedes the shared tokens so the design palette survives.
- 2026-12-15 — [Next.js private folders](https://nextjs.org/docs/app/getting-started/project-structure#private-folders) exclude underscore-prefixed folders. The encoded folder `%5Fprimitives` exposes `/_primitives` in development.

## Implementation notes

- SeasonChart specifies pressed buttons. Left and Right wrap and select, Home and End select the first and last options, and only the pressed button is in the tab order. The reference uses 14px text, 34px segments, a 4px gap between segments and 3px track padding. A transparent pseudo-element extends each hit area to 44px.
- The reference specifies a default cursor for disabled buttons and no additional disabled colour, hover or active treatment. Buttons use native disabled behaviour.
- The shared import supplies the focus outline and offset. The app inherits line height where the design leaves it unspecified.

## Contrast

WCAG AA for normal text requires at least 4.5:1. Ratios use linearised sRGB relative luminance and are rounded for display. Ghost buttons expose the ground beneath them.

| Text | Background | Ratio | AA |
| --- | --- | ---: | --- |
| `ink` | `ground` | 12.94:1 | Pass |
| `ink-2` | `ground` | 9.08:1 | Pass |
| `muted` | `ground` | 6.07:1 | Pass |
| `water` | `ground` | 4.97:1 | Pass |
| `dry-text` | `ground` | 6.30:1 | Pass |
| `ink` | `map` | 11.87:1 | Pass |
| `muted` | `map` | 5.57:1 | Pass |
| `water` | `map` | 4.56:1 | Pass |
| `ink` | `surface` | 14.05:1 | Pass |
| `on-water` | `water` | 5.67:1 | Pass |
| `surface` | `ink` | 14.05:1 | Pass |

## Checks on 2026-12-15

- Before implementation Vitest failed to resolve both primitive imports. Afterwards both tests passed. Biome covers the components and `make check` runs Vitest with one worker.
- Chromium returned 200 in development and 404 in production for `/_primitives`. Computed styles showed Instrument Sans, tabular figures, 88% headline stretch, 44px buttons, and a 2px water outline with 3px offset on each keyboard-focused control. See the [default preview](../progress/phase-04/primitives.png) and [keyboard focus](../progress/phase-04/keyboard-focus.png).
- Scanning app and component sources for raw hex colours and pixel lengths outside the app theme found no matches.
- The initial backend run could not connect to PostgreSQL. With local PostGIS running, `make check` passed, including the production build and 27 backend tests. Starlette warned about deprecated TestClient use of httpx.
