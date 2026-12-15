# Phase 06: Grain field

## Goal

Replace the map placeholder with the signature NDVI grain map. `docs/design/grain-field.ts` is integrated on a MapLibre canvas source, over a muted basemap, with the field outline. It redraws only when the date or the data changes and prefetches neighbouring dates. There is a fallback when WebGL is unavailable. The grain is static: no animation and no pointer physics.

## Read first

- `docs/design/grain-field.md`
- `docs/design/grain-field.ts`
- `docs/design/HANDOFF.md` ("What changes from the mockup")

## Tasks

- [ ] **Verify before coding** (record under Verified):
  - [ ] how to refresh a non-animated MapLibre canvas source after redrawing (`animate: false` plus the documented repaint/update call for the installed MapLibre version);
  - [ ] OpenFreeMap terms of use and attribution requirements, and the style URL for a muted basemap;
  - [ ] the MapLibre version and how it detects WebGL support.
- [ ] Bring `grain-field.ts` into `apps/web/src/map/` unchanged in behaviour. Adapt only types and imports; strip any pointer or animation code paths the handoff says to drop. Record any diff from the reference.
- [ ] MapLibre map with the muted basemap, attribution per the OpenFreeMap terms, and the camera fitted to the field.
- [ ] Canvas source placed at the coordinates and with the wiring `grain-field.md` describes. Draw from the `/grid` response.
- [ ] Field outline layer styled per `grain-field.md` and the tokens.
- [ ] Redraw on date change or data change only; no render loop.
- [ ] Prefetch the `/grid` responses for the neighbouring usable dates (previous and next) and keep a small LRU.
- [ ] Loading, empty, error and cloudy-date states for the map, per `components.md` and `grain-field.md`.
- [ ] No-WebGL fallback exactly as `grain-field.md` specifies.
- [ ] Legend (the NDVI ramp, the one allowed gradient) per the tokens and `components.md`.
- [ ] Review pass with the design skills `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max` and `ui-ux-pro-max:design`: report the findings, then fix only what departs from `docs/design/`, and ask before any other change.
- [ ] Progress screenshots in `docs/progress/phase-06/`.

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

_(empty: canvas source refresh method, OpenFreeMap terms/style URL/attribution, MapLibre version, WebGL detection)_
