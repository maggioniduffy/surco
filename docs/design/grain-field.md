# Grain field

The field drawn as grain: one small square per 10 m Sentinel-2 pixel, coloured by NDVI. It's the signature of the product, so it has to look as precise as in the mockup.

**Static.** No pointer interaction, no springs, no jiggle. The mockup's physics is intentionally left out. Redraw only when the date, the data or the map view changes.

## Data contract (from the API, phase 03)

`GET /fields/{id}/grid?date=YYYY-MM-DD` returns the pixels for the field's bbox buffered by ~300 m, in the scene's UTM grid:

```jsonc
{
  "date": "2026-12-11",
  "width": 120, "height": 96,          // pixels
  "bounds": [[lng, lat] x4],           // corners TL, TR, BR, BL in WGS84 (for MapLibre)
  "ndvi": "<base64 Float32Array>",     // row-major, NaN = masked (cloud, shadow, nodata)
  "inside": "<base64 Uint8Array>",     // 1 = pixel centre inside the field polygon
  "validPct": 98
}
```

About 12k pixels for a 50 ha field. Keep it under 100 KB. Cache it per (field, date) and prefetch the neighbouring dates.

## Rendering on the map

Use a MapLibre **canvas source** with the four `bounds` corners, so the grain moves and zooms with the map:

1. Create an offscreen `<canvas>` of size `width × cell` by `height × cell`, with `cell = 6` px per pixel.
2. Draw with `drawGrain()` from `grain-field.ts`.
3. `map.addSource('grain', { type: 'canvas', canvas, coordinates: bounds, animate: false })` and add a `raster` layer with `raster-resampling: 'nearest'`.
4. On date change, redraw the canvas and call `source.play(); source.pause();` (or trigger a repaint), so MapLibre picks up the new pixels. Check the current MapLibre docs for the right way to refresh a non-animated canvas source.
5. Field outline: a GeoJSON `line` layer from the field polygon, 1px, `rgba(30,43,34,.35)`.

Basemap: very quiet. Either no basemap (the `map` colour as background, as in the mockup) or OpenFreeMap with all layers muted to near `map`. Free, no key; check its terms. No satellite imagery: it would compete with the grain.

## Drawing rules

| Pixel | Square | Colour | Density |
|---|---|---|---|
| Inside field, valid | 0.48 × cell | NDVI bucket (12-step ramp) | all |
| Inside field, masked | none | — | — |
| Outside field, valid | 0.32 × cell | Same bucket, desaturated, 50% alpha | keep ~42%, deterministic hash of (x, y), not `Math.random` |
| Ring | 0.28 × cell | `rgba(30,43,34,.26)` | ~3 points per edge pixel, scattered outward 1–3 cells, deterministic |

- Each square gets a small, fixed sub-pixel offset (hash of x, y; ±0.12 cell), so the grid doesn't look like a raster. It must be the same for every date, so a date change only changes colours.
- Draw grouped by colour (one `fillStyle` per bucket) for speed.
- Edge pixels inside the field get no special treatment: real data already shows the edge effect, and the backend's inward buffer only affects the statistics.
- `devicePixelRatio`: scale the offscreen canvas by DPR, capped at 2.

## Fallbacks

- No `bounds` or no WebGL: render the same canvas in a plain `<canvas>` inside the panel, fitted to the field (as in the mockup), without the map.
- Screen readers: the map is decorative (`aria-hidden`). The metrics and the chart table carry the information.

## Reference

`grain-field.ts` has the drawing functions, framework-agnostic and typed. The original mockup logic (synthetic circle, with physics) is in `reference/Main.dc.html` (`build`, `paint`, `draw`). Use it only for the visual values; don't port `step`, `kick` or `jiggle`.
