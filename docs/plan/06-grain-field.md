# Phase 06: Grain field

## Goal

Replace the map placeholder with the signature NDVI grain map. `docs/design/grain-field.ts` is integrated on a MapLibre canvas source, over a muted basemap, with the field outline. It redraws only when the date or the data changes and prefetches neighbouring dates. There is a fallback when WebGL is unavailable. The grain is static: no animation and no pointer physics.

## Read first

- `docs/design/grain-field.md`
- `docs/design/grain-field.ts`
- `docs/design/HANDOFF.md` ("What changes from the mockup")

## Tasks

- [x] **Verify before coding** (record under Verified):
  - [x] how to refresh a non-animated MapLibre canvas source after redrawing (`animate: false` plus the documented repaint/update call for the installed MapLibre version);
  - [x] OpenFreeMap terms of use and attribution requirements, and the style URL for a muted basemap;
  - [x] the MapLibre version and how it detects WebGL support.
- [x] Bring `grain-field.ts` into `apps/web/src/map/` unchanged in behaviour. Adapt only types and imports; strip any pointer or animation code paths the handoff says to drop. Record any diff from the reference.
- [x] MapLibre map with the muted basemap, attribution per the OpenFreeMap terms, and the camera fitted to the field.
- [x] Canvas source placed at the coordinates and with the wiring `grain-field.md` describes. Draw from the `/grid` response.
- [x] Field outline layer styled per `grain-field.md` and the tokens.
- [x] Redraw on date change or data change only; no render loop.
- [x] Prefetch the `/grid` responses for the neighbouring usable dates (previous and next) and keep a small LRU.
- [x] Loading, empty, error and cloudy-date states for the map, per `components.md` and `grain-field.md`.
- [x] No-WebGL fallback exactly as `grain-field.md` specifies.
- [x] Legend (the NDVI ramp, the one allowed gradient) per the tokens and `components.md`.
- [x] Review pass with the design skills `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max` and `ui-ux-pro-max:design`: report the findings, then fix only what departs from `docs/design/`, and ask before any other change.
- [x] Progress screenshots in `docs/progress/phase-06/`.

## Acceptance criteria

- The grain renders from real `/grid` data for the phase 02 pivot, and the irrigated circle is visibly distinct from its surroundings.
- Changing dates redraws once (verified with a performance trace: no continuous animation frames while idle).
- Neighbouring dates are prefetched, and a scrub to an adjacent date shows no network wait.
- With WebGL disabled, the fallback appears and the page stays usable.
- Basemap attribution is present and compliant with the verified terms.
- The check command passes.

## Out of scope

Pointer interaction, animation, 3D, other layers, water balance.

## Gotchas

- A canvas source with `animate: true` repaints every frame. That's wrong here; use the verified manual refresh.
- Device pixel ratio: size the canvas per `grain-field.md`, or it will look blurry or cost too much.
- Grid coordinates come from the field's UTM grid. Make sure the corner coordinates match what the API sends (EPSG:4326) as defined in the contract.
- The OpenFreeMap public instance is free but has fair-use expectations. Don't hammer it from tests; mock tiles in Playwright.

## Verified

- 2026-12-15 — [EOX WMTS capabilities](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml) list `s2cloudless-2025_3857` with matrix set `g` (Web Mercator, zooms 0–21). The HTTPS template is `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg` (row before column). Córdoba (−63.9, −32.0), `12/2432/1320.jpg`, returned HTTP 200, `image/jpeg`, 256×256. [License and attribution](https://cloudless.eox.at/documentation/license).

- 2026-12-15 — Installed MapLibre GL JS 6.22.0. With `animate: false`, call `play()` then immediately `pause()`. The former schedules repaint and the latter prepares the texture before clearing the playing flag. See [CanvasSource](https://maplibre.org/maplibre-gl-js/docs/API/classes/CanvasSource/) and [6.22.0 implementation](https://github.com/maplibre/maplibre-gl-js/blob/v6.22.0/src/source/canvas_source.ts).
- 2026-12-15 — [MapLibre 6.22.0 Map](https://github.com/maplibre/maplibre-gl-js/blob/v6.22.0/src/ui/map.ts) requests a WebGL2 context and throws GPUInitializationError when unavailable. Handle map initialization failure without allocating a second context.
- 2026-12-15 — [OpenFreeMap terms](https://openfreemap.org/tos/) and [attribution](https://openfreemap.org/#attribution). Public interactive use is free without a key. Keep MapLibre’s built-in source attribution for OpenFreeMap, OpenMapTiles and OpenStreetMap contributors. Avoid automated collection, mock tiles in tests. Verified [Positron](https://tiles.openfreemap.org/styles/positron) returns a version 8 style with the openmaptiles vector source.

## Implementation notes

- The renderer lives in `apps/web/components/map/grain-field.ts`. It reads the five NDVI stops and ring colour from the theme instead of literal values. Strict indexed-access guards and formatting are the other differences from the reference. Grid decoding, jitter, buckets, density, sizing and DPR cap are unchanged.
- The map uses the existing style URL, a translucent map-colour layer below the grain, and the existing token-based outline. The canvas stays hidden while MapLibre uses it and becomes the plain field view without WebGL or bounds.
- Only usable dates enter the query window. The selected grid loads first, then the previous and next grids share its query options. Inactive grids expire after one minute. A failed grid retries independently of backfill.

## Checks

- 2026-12-15 — Before implementation, 5 new tests failed and the existing 13 map tests passed. After implementation all 18 map tests passed. The full web suite passed (62 tests) and web lint passed.
- Pending with the stack stopped: real Pivot screenshots, adjacent-date network check, idle frame count, no-WebGL screenshot, design review and full project check.

## Close-out (2026-12-15)

- Design review (Codex worker, read-only) with taste-skill 2.5.1, design-taste-frontend v2, ui-ux-pro-max (+CLI), ui-ux-pro-max design (no applicable work), design-critique, accessibility-review, ux-copy, frontend-design; dataviz run by the parent. Score 7.9/10, no blockers. The one departure (attribution clipped, low contrast) is fixed; the user approved the improvements listed in STATUS.md decisions.
- Live acceptance at b552b15: idle 0 redraws / 0 renders in 5 s, one redraw after a date change; neighbour grid prefetched 14.9 s before the move with no second request; no-WebGL fallback renders and the scrubber keyboard still works; attribution links present; irrigated circle distinct (Nov 2 dense green, Dec 7 sparse gold).
- `make check` green after the review fixes: 75 web tests, 28 backend tests, lint, mypy, production build.
- Screenshots in docs/progress/phase-06/.
