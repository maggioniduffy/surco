# Copy

## Rules

- English, sentence case, plain verbs. No ALL CAPS, no "→".
- Name things the way a farmer or agronomist would: "Canopy moisture", not "NDMI value". Put the index in parentheses the first time.
- An action keeps its name across the flow: "Add field" → toast "Field added". "Set a dryness alert" → "Alert set".
- Errors say what happened and what to do. No apologies.
- Estimates are named as estimates. Never say "soil moisture".

## Status headline

`z = (ndmi_selected − mean_ndmi_same_week_past_seasons) / sd_same_week_past_seasons`. Same week = ±7 days of day-of-year, across the previous 4 seasons. If fewer than 2 past seasons exist, skip the comparison.

| Condition | Headline | Colour |
|---|---|---|
| z ≤ −1 | Drier than usual for this time of year | `dry-text` |
| −1 < z ≤ −0.5 | Slightly drier than usual | `dry-text` |
| z > −0.5 | Within the usual range | `ink` |
| < 2 past seasons | Not enough history to compare yet | `ink` |

Paragraph:
- If z ≤ −0.5: "Canopy moisture is {abs(z), 1 decimal} standard deviations below the same week in the last {n} seasons." Then, if one sector's NDMI is clearly lower than the field mean (define the threshold in phase 07): "The {north-east} sector is driest."
- If within range: "Canopy moisture is close to the same week in the last {n} seasons."
- If there isn't enough history: "Surco compares each week with past seasons. Once this field has two seasons of images, you'll see how this one compares."

Write numbers out with words ("four seasons") up to nine.

## Fixed strings

| Where | Text |
|---|---|
| Date caption | {n}% of the field clear |
| Cloudy tick label | {date}, too cloudy to use |
| Legend | Bare or dry · Dense, green · Missing grain is cloud or shadow |
| Draw hint | Click to place corners. Double-click to finish. |
| Loading | Fetching satellite images for this field. This can take a minute. |
| No image | No cloud-free image yet. Sentinel-2 passes every few days. |
| Load error | Couldn't load images for this field. + [Try again] |
| Field too small | This field is smaller than 1 ha. Draw a larger area so there are enough 10 m pixels. |
| Footer | Estimates from Sentinel-2 L2A and Open-Meteo. Canopy moisture (NDMI) describes the leaves, not the water in the soil. |

(The legend's three strings are separate elements. The "·" here only separates them in this table.)

Dates: "Dec 11, 2026" for the selected date, "Dec 11" elsewhere. Use `Intl.DateTimeFormat('en-US')`. Add `es-AR` later if i18n is added.
