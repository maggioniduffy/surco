# Surco: design handoff

Source design: the "Surco — UI design" canvas (https://claude.ai/artifact/ErEQG5MVUwwMsQZ34bEyg8), artboard "Field dashboard". A copy of its source is at `reference/Main.dc.html`. Treat that file as the **visual spec**: its values, not its markup or runtime, are what to replicate.

## Load on demand

Read only the file the current task needs:

| File | Read when |
|---|---|
| `tokens.md` + `tokens.css` | Setting up Tailwind / global styles (phase 04) |
| `components.md` | Building any screen or component (phase 05) |
| `grain-field.md` + `grain-field.ts` | Building the field map (phase 06) |
| `copy.md` | Writing any UI text, status logic or errors |
| `reference/Main.dc.html` | Only to look up an exact value not found above |

## What changes from the mockup

- **No cursor physics.** The mockup's grain reacts to the pointer (attract/repel + spring back) and jiggles on date change. **Drop both.** The grain is drawn once and redrawn only when the selected date or the data changes.
- **The map is real.** In the mockup, the field is a synthetic circle and the neighbouring plots are decoration. In the app, the grain comes from the API's NDVI grid for the selected date, placed on a MapLibre map (see `grain-field.md`).
- **The data is real.** Everything in the mockup is sample data. Never ship sample numbers. Loading, empty and error states are defined in `components.md`.

## Non-negotiables

- The grain field is the one bold element. Everything else stays quiet: no cards with shadows, no gradients (the legend ramp is the one exception), no ALL CAPS labels, no monospace labels, no "→" in buttons.
- Numbers use tabular figures.
- WCAG AA contrast, visible focus (2px #1F6F8B outline, 3px offset), 44px minimum touch targets.
- Cloudy dates are visible but not selectable.
- Copy never claims NDMI or Kc measure soil water.
