# Tokens

Implementation: `tokens.css` (Tailwind v4 `@theme`). If the project is on Tailwind v3, map the same names in `tailwind.config.ts`.

## Color

| Token | Hex | Use |
|---|---|---|
| `ground` | #EEF1EC | Page background |
| `map` | #E3E8E1 | Map panel background, segmented control track |
| `surface` | #F8FAF7 | Raised controls (secondary button, active segment) |
| `line` | #C9D1C6 | Borders of secondary buttons, chart baseline |
| `band` | #D3DBD0 | "Usual range" band in charts |
| `ink` | #1E2B22 | Main text, primary button background, chart line |
| `ink-2` | #33443A | Body paragraph under the headline |
| `muted` | #4D5E51 | Labels, captions, axis text (passes 4.5:1 on `ground` and `map`) |
| `water` | #1F6F8B | Only action colour: selected date, water values, alert button, focus ring |
| `dry-text` | #7A4E0E | Headline when the field is drier than usual |
| `tick-idle` | #8FA39A | Unselected clear-date ticks |
| `tick-cloud` | #A9B5AC | Border of cloudy-date ticks (hollow) |

### NDVI ramp (grain + legend)

5 stops, interpolated into **12 buckets** for drawing:

| Stop | Hex | Meaning |
|---|---|---|
| 0 | #B7791F | Bare soil or very dry |
| 1 | #C7A43C | Sparse |
| 2 | #8FA33B | Moderate |
| 3 | #2E6B3F | Dense, green |
| 4 | #1C4A2B | Very dense |

Bucket index = `clamp(round((ndvi − 0.12) / 0.74 × 11), 0, 11)`.

Context outside the field (neighbouring land): the same ramp desaturated, drawn at 50% alpha. The mockup used fixed tones (`rgba(150,163,138,.55)`, `rgba(176,170,136,.5)`, `rgba(124,146,118,.5)`, `rgba(164,176,150,.55)`); use those as fallback if no data exists outside the field.

Ring around the field: `rgba(30,43,34,.26)`. Field outline: `rgba(30,43,34,.35)`, 1px.

## Type

- One family: **Instrument Sans** (Google Fonts, variable `wdth` 75–100, `wght` 400–700). Load with `next/font/google`.
- `font-variant-numeric: tabular-nums` on every number.

| Role | Size / line-height | Weight | Other |
|---|---|---|---|
| Status headline (h1) | 40 / 1.08 | 600 | letter-spacing −0.025em, `font-stretch: 88%` |
| Metric value | 32 | 550 | letter-spacing −0.02em; unit inline at 16 / 450 in `muted` |
| Wordmark | 19 | 650 | letter-spacing −0.02em |
| Section heading (h2) | 18 | 600 | |
| Body | 17 / 1.5 | 400 | max-width 44ch |
| Selected date | 17 | 600 | |
| Button, control | 15 | 550 primary, 400 secondary | |
| Label, caption | 14 | 400 | `muted` |
| Small caption, axis, legend | 13 (axis 12) | 400 | `muted` |

Mobile (< 640px): headline 32, metric 28. Everything else unchanged.

## Shape and space

- Radius: map panel 28px; pills (buttons, field switcher, segmented control) fully rounded (`height / 2`); ticks 4px; chart bars 3px.
- No shadows anywhere.
- Page: max-width 1360px, side padding 32px (20px on mobile).
- Layout: two columns that wrap. Map column `flex: 999 1 560px`; side column `flex: 1 1 420px`, max-width 500px; gap 40px.
- Vertical rhythm in the side column: 32px between blocks, 12px inside a block.
- Map column stretches to the height of the side column (`align-items: stretch` on the row); the map panel takes the free height (`flex: 1 1 auto`), min-height 560px desktop, 420px under 640px width. The DateScrubber stays at the bottom of the column.

## Motion

- Ticks: `scaleY(1.15)` on hover, 120ms ease, from the bottom. Off with `prefers-reduced-motion`.
- Grain: no animation. Redraw on date change.
- No entrance animations.
