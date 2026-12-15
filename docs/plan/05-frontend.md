# Phase 05: Frontend dashboard

## Goal

Build the field dashboard exactly as `components.md` specifies, wired to the phase 03 API. It includes the header, field switcher, draw mode, DateScrubber, StatusHeadline, MetricGrid, SeasonChart, WaterBalanceBars and every loading, empty and error state, with all strings from `copy.md`. The map may be a placeholder until phase 06.

## Read first

- `docs/design/components.md`
- `docs/design/copy.md`
- `docs/design/tokens.md` (layout rules section)
- `docs/plan/00-overview.md` (API surface)

## Tasks

- [x] Typed API client (`apps/web/lib/api.ts`) from the phase 03 OpenAPI schema (openapi-typescript). No `any`.
- [x] Zustand store: selected field, selected date, draw mode, and UI state. Server data goes through a fetch layer with caching, not the store. TanStack Query owns the server cache.
- [x] Copy module: every UI string comes from `copy.md`, kept in one `copy.ts`, with the status headline logic implemented exactly as `copy.md` defines it. No inline strings in components.
- [x] Layout per `components.md` and the `tokens.md` layout rules: the map column stretches to the side column's height, plus the responsive breakpoints.
- [x] Components, each with every state listed in `components.md` (loading, empty, error, disabled, focus) and its keyboard behaviour:
  - [x] Header
  - [x] Field switcher
  - [x] Draw mode with terra-draw (polygon draw and edit). Validate client-side, then `POST /fields`; show backfill progress via polling `GET /fields/{id}`.
  - [x] DateScrubber: cloudy dates visible but not selectable.
  - [x] StatusHeadline
  - [x] MetricGrid (tabular figures)
  - [x] SeasonChart: hand-written SVG with `d3-scale` and `d3-shape` only.
  - [x] WaterBalanceBars
- [x] Until phase 07 ships its endpoints, StatusHeadline and WaterBalanceBars render their **empty/loading** states. Sample numbers never ship; fixtures are allowed only in tests.
- [x] Map column: a placeholder that follows the layout rules (phase 06 replaces it). terra-draw needs a MapLibre instance; if draw mode needs the real map now, mount a bare MapLibre map with the muted basemap and leave the grain to phase 06.
- [x] Component tests (testing-library) for keyboard behaviour and states, and one Playwright happy path (create field → backfill → select date). Playwright runs locally only.
- [x] Review pass with the design skills `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max` and `ui-ux-pro-max:design`: report the findings, then fix only what departs from `docs/design/`, and ask before any other change.
- [x] Progress screenshots in `docs/progress/phase-05/`.

## Acceptance criteria

- Every component in `components.md` that belongs to this dashboard exists, with every listed state reachable (verified on a dev states page or by API mocking).
- Every user-visible string traces back to `copy.md`.
- The full keyboard flow works: switch field, enter draw mode, scrub dates (skipping cloudy ones), with a visible focus ring everywhere.
- The layout matches the side-column-height rule at the breakpoints in `tokens.md`.
- No sample data in production code paths, and no claims that NDMI or Kc measure soil water.
- The check command and the tests pass.

## Out of scope

The grain field rendering (06), water balance computations (07), visual polish beyond the spec (09).

## Gotchas

- terra-draw needs its MapLibre adapter, and the versions must match. Verify the adapter API before coding and record it under Verified.
- SeasonChart needs an accessible data table alternative. It can be stubbed here and must be finished in phase 09.
- Polling backfill status: back off, and stop on `done` or `failed`.
- `NEXT_PUBLIC_*` variables are public. Never put secrets there.

## Verified

- 2026-12-15 — [OpenFreeMap](https://openfreemap.org/) and its [terms](https://openfreemap.org/tos/) allow interactive public maps at $0 without registration, a card or an API key. MapLibre displays the required OpenMapTiles and OpenStreetMap attribution from the style. Keep the attribution control visible. Phase 05 uses the configured style unchanged, defaulting to Positron when unset. Muting and grain belong to phase 06.
- 2026-12-15 — [MapLibre GL JS 6.22.0](https://maplibre.org/maplibre-gl-js/docs/) and [Terra Draw 1.40.0](https://www.npmjs.com/package/terra-draw/v/1.40.0) satisfy [adapter 1.5.0](https://www.npmjs.com/package/terra-draw-maplibre-gl-adapter/v/1.5.0) peers `>=4` and `^1.0.0`. On map load, pass `new TerraDrawMapLibreGLAdapter({ map })` as the Terra Draw adapter, start polygon mode and switch to select mode on finish for vertex editing. Vitest exercised drawing and dragging through the installed adapter with MapLibre mocked. Terra Draw supplies `ValidateNotSelfIntersecting` and Turf-derived spherical area via `ValidateMinAreaSquareMeters(feature, 10000)`.
- 2026-12-15 — [D3 area](https://github.com/d3/d3/blob/main/docs/d3-shape/area.md) supports separate lower and upper boundaries and gaps via `defined`. SeasonChart aligns July–June by month and day on a leap-year calendar. Each day uses the mean of clear readings within ±7 days per past season, then mean ± one population SD across up to four seasonal means. NDVI uses min–max with two or three contributing seasons. Fewer than two leave a gap.

- 2026-12-15 — [TanStack Query useQuery](https://tanstack.com/query/latest/docs/framework/react/reference/functions/useQuery) accepts a `refetchInterval` callback receiving the query. Read `query.state.data` and return milliseconds or `false`. The dashboard polls pending and running jobs with exponential delays from one to thirty seconds. Done and failed jobs stop polling.
- 2026-12-15 — [openapi-typescript CLI](https://openapi-ts.dev/cli) accepts a local schema and an output path via `-o`. Run `nice -n 15 pnpm --filter web gen:api` from the repository root after API changes. It imports FastAPI with uv, writes `apps/web/lib/openapi.json` and generates `apps/web/lib/schema.d.ts`. Both files belong in version control. Generation succeeded without a running server or database.
- 2026-12-15 — Headed Google Chrome rendered [OpenFreeMap Positron](https://tiles.openfreemap.org/styles/positron). Vector tiles at zooms 9, 13 and 14 returned 200. The reference pivot itself has little mapped detail. Zooming out in [draw mode](../progress/phase-05/draw-mode.png) exposed roads. The console 404 came from [the local favicon](http://127.0.0.1:3000/favicon.ico). Use `NEXT_PUBLIC_BASEMAP_STYLE_URL=https://tiles.openfreemap.org/styles/positron` in the local environment as in `.env.example`.
- 2026-12-15 — [Dashboard](http://127.0.0.1:3000/) and [development states](http://127.0.0.1:3000/_states) captured in [phase screenshots](../progress/phase-05/). The states page made no Surco API requests. Checked widths from 280 through 1440. The pivot's 76 ticks need at least 608 pixels before gaps. The gap shrinks from one segment gap to half a gap, then ticks and date-aligned month labels scroll together using native horizontal overflow. The selected clear date stays in view on load and during keyboard navigation. On Pivot, ArrowLeft changed Dec 7 to Dec 4, 2026, NDVI from 0.19 to 0.21 and NDMI from −0.12 to −0.05.
- 2026-12-15 — [Local Playwright test](../../apps/web/e2e/dashboard.spec.ts) requires the backfilled Pivot, `make api` and `pnpm --filter web dev`. Run `nice -n 15 pnpm --filter web e2e` separately. The first draw returned 422 before the camera settled. Waiting for field tiles allowed a 1.75 ha polygon to be created. The process received SIGTERM after 4 min 54 s during the [Earth Search](https://earth-search.aws.element84.com/v1) backfill. There were 32 observations before manual API cleanup (DELETE 204, GET 404). End-to-end completion remains unverified. The test now allows three hours for a cold backfill.
- 2026-12-15 — `make check` passed with 56 web tests and 27 worker tests. The [states route](http://127.0.0.1:3000/_states) returned 200 in development and 404 on the production build, where the dashboard returned 200.
- 2026-12-15 — A hidden jsdom document skipped the first backfill poll until [background refetching](https://tanstack.com/query/latest/docs/framework/react/reference/useQuery) was enabled. The regression now observes `done`, loads observations and stops polling while hidden. Headed Chrome still reported the first tab visible after Playwright activated a second tab, so the cause of the live date failure remains unconfirmed. The test now [activates the dashboard](https://playwright.dev/docs/api/class-page#page-bring-to-front) after API completion.

## Close-out (2026-12-15)

- E2E happy path passed locally in 1.2 h (field 7f03a953-6d11-4e37-9608-8a319aac27c0 created, backfilled, date selected by keyboard, deleted). The first live run (76 min) reached `done` but the page never loaded the dates; fixed in ddd9ab5 by polling backfill status in the background (TanStack pauses interval refetches in hidden documents) and bringing the e2e page to the front. A mid-run `layout.tsx` edit (forced dev reload) is the alternative cause; the rerun had neither.
- Design review (coordinator): taste-skill is aimed at marketing sites and conflicts with docs/design (heroes, photos, entrance motion, hover lifts), so only its accessibility/tap-size checks applied; `ui-ux-pro-max:ui-ux-pro-max` a11y, interaction, layout and chart checks passed; `ui-ux-pro-max:design` (brand/logo generation) not applicable. No departures from docs/design/. Fixed with user approval: page title "Surco", disabled pill buttons at `--opacity-disabled` 0.5. Remaining: SeasonChart hidden table is minimal (phase 09); map nearly empty at field zoom until the grain (phase 06).
- Resolved after close-out: deleting a field while its backfill runs used to make the worker log a LookupError (phase 03 code); the worker now skips deleted fields quietly.

