# Components: field dashboard

Exact values are in `tokens.md`. Copy and status rules are in `copy.md`. Build each item as its own React component.

```
┌ Header ────────────────────────────────────────────────────────┐
│ ◯ Surco                               [North pivot ▾] [Add field]│
├────────────────────────────────────┬───────────────────────────┤
│ FieldMap (grain on MapLibre)       │ StatusHeadline            │
│  field name + area (top-left)      │ MetricGrid (2×2)          │
│  NdviLegend (bottom-left)          │ SeasonChart + toggle      │
│                                    │ WaterBalanceBars          │
│ DateScrubber                       │ Actions                   │
├────────────────────────────────────┴───────────────────────────┤
│ Footer note                                                    │
└────────────────────────────────────────────────────────────────┘
```

Under ~1000px the side column wraps below the map.

## State

One store (Zustand) per field page:
- `selectedDate`: defaults to the latest clear observation.
- `metric`: `'ndvi' | 'ndmi'`. Defaults to `ndmi`, since the status talks about moisture.

FieldMap, DateScrubber, StatusHeadline, MetricGrid and SeasonChart all read `selectedDate`.

## Header

- Logo: 28px circle (stroke `ndvi-3`, 1.5px), an arm from the centre to the top-right and a 2px centre dot. It reads as a centre pivot. Wordmark "Surco".
- Field switcher: pill, 44px high, `surface` background, `line` border, chevron icon. Opens a listbox of the user's fields.
- "Add field": pill, `ink` background, `surface` text. Starts drawing mode on the map.

## FieldMap

- Rounded panel (28px), `map` background, overflow hidden. It fills the column's free height, so map + scrubber end level with the side column (min-height 560px).
- Top-left: field name (15/600) and "52 ha, corn, planted mid-September" (14, muted). Area comes from PostGIS; crop and planting date come from the field record. Omit the parts that are unknown.
- Bottom-left: NdviLegend: a 200×8px ramp bar, "Bare or dry" / "Dense, green" under it, then "Missing grain is cloud or shadow".
- The grain rendering is in `grain-field.md`.
- Overlay text has `pointer-events: none`.
- **Drawing mode** (Add field): terra-draw polygon. The grain is hidden while drawing, with a hint at the top: "Click to place corners. Double-click to finish." When the polygon is closed, ask for the name in a small inline form, then show the loading state.
- **Loading** (backfill running): field outline only, plus a caption: "Fetching satellite images for this field. This can take a minute." No spinner over the map.
- **No clear image yet**: outline only. "No cloud-free image yet. Sentinel-2 passes every few days."
- **Error**: outline plus "Couldn't load images for this field." and a "Try again" button.

## DateScrubber

- Header row: selected date (17/600, e.g. "Dec 11, 2026") on the left; "98% of the field clear" (14, muted) on the right.
- One `<button>` per observation of the season in a flex row (gap 4px, height 52px, aligned to the bottom). Each bar is `flex: 1`, at least 8px wide, radius 4px.
  - Clear, idle: 36px, `tick-idle` fill.
  - Clear, selected: 52px, `water` fill, `aria-pressed="true"`.
  - Cloudy (valid < 70%): 20px, hollow (`tick-cloud` 1.5px border), `disabled`.
- `aria-label` per bar: "Dec 11, 98% clear" or "Oct 2, too cloudy to use". Wrap in `role="group" aria-label="Satellite images this season"`.
- Month labels under it (13, muted), positioned by date, not spaced evenly.
- Keyboard: Left/Right arrows move between clear dates while the group has focus (roving tabindex).

## StatusHeadline

- h1, 40px, colour `dry-text` when drier than usual, otherwise `ink`. Text and logic are in `copy.md`.
- Paragraph under it (17/1.5, `ink-2`, max 44ch).

## MetricGrid

`<dl>`, two columns, gap 24px. Label (`dt`, 14, muted) above value (`dd`, 32/550):
1. Vegetation (NDVI): two decimals.
2. Canopy moisture (NDMI): two decimals.
3. Water need per day: value in `water`, e.g. "5.5" + " mm, 55 m³/ha" at 16/450 muted.
4. Rain, last 7 days: "3" + " mm".

## SeasonChart

- h2 "This season against the last four" plus a segmented control ("Vegetation" / "Moisture"): `map` track, 3px padding, active segment `surface`, 34px high. Buttons with `aria-pressed`.
- SVG (viewBox 440×190, width 100%):
  - `band` area: the usual range across the last 4 seasons (mean ± 1 SD for NDMI; for NDVI use the same, or min–max if there are fewer than 4 seasons).
  - This season: 2px `ink` line through clear observations only, with 3px dots filled `ground` and stroked `ink`.
  - Selected date: 1.5px vertical `water` rule; its dot becomes 5.5px, filled `water`.
  - Month labels at 12px, muted.
  - Y range: NDVI 0.1–0.9, NDMI −0.15–0.55.
- Legend: "This season" (line swatch), "Usual range, last four seasons" (band swatch).
- Give the SVG `role="img"` and an `aria-label` that describes the comparison. Add a visually hidden table of the values.
- Hand-written SVG with `d3-scale` / `d3-shape`. No chart library, so the look stays exact.

## WaterBalanceBars

- h2 "Weekly water need and rain".
- SVG (440×130): 8 weeks ending at the latest observation. For each week, a filled `water` bar (crop need) and next to it an outlined `water` bar (rain), 20px wide, 2px apart, 54px per week. A 1px `line` baseline. First and last week dates as axis labels.
- Legend: "Crop need", "Rain", and "Shortfall since Oct 23: 112 mm" (sum of max(0, need − rain) per week).

## Actions

- "Set a dryness alert": pill, `water` background, white text. Opens alert settings (phase 07).
- "Download CSV": pill, transparent background, `line` border.

## Footer

13/1.5, muted: "Estimates from Sentinel-2 L2A and Open-Meteo. Canopy moisture (NDMI) describes the leaves, not the water in the soil." Drop the mockup's "Sample data for layout."
