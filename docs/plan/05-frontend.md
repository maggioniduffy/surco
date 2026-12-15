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
- [ ] Components, each with every state listed in `components.md` (loading, empty, error, disabled, focus) and its keyboard behaviour:
  - [ ] Header
  - [ ] Field switcher
  - [ ] Draw mode with terra-draw (polygon draw and edit). Validate client-side, then `POST /fields`; show backfill progress via polling `GET /fields/{id}`.
  - [ ] DateScrubber: cloudy dates visible but not selectable.
  - [ ] StatusHeadline
  - [ ] MetricGrid (tabular figures)
  - [ ] SeasonChart: hand-written SVG with `d3-scale` and `d3-shape` only.
  - [ ] WaterBalanceBars
- [ ] Until phase 07 ships its endpoints, StatusHeadline and WaterBalanceBars render their **empty/loading** states. Sample numbers never ship; fixtures are allowed only in tests.
- [ ] Map column: a placeholder that follows the layout rules (phase 06 replaces it). terra-draw needs a MapLibre instance; if draw mode needs the real map now, mount a bare MapLibre map with the muted basemap and leave the grain to phase 06.
- [ ] Component tests (testing-library) for keyboard behaviour and states, and one Playwright happy path (create field → backfill → select date). Playwright runs locally only.
- [ ] Review pass with the design skills `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max` and `ui-ux-pro-max:design`: report the findings, then fix only what departs from `docs/design/`, and ask before any other change.
- [ ] Progress screenshots in `docs/progress/phase-05/`.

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

- 2026-12-15 — [TanStack Query useQuery](https://tanstack.com/query/latest/docs/framework/react/reference/functions/useQuery) accepts a `refetchInterval` callback receiving the query. Read `query.state.data` and return milliseconds or `false`. The dashboard polls pending and running jobs with exponential delays from one to thirty seconds. Done and failed jobs stop polling.
- 2026-12-15 — [openapi-typescript CLI](https://openapi-ts.dev/cli) accepts a local schema and an output path via `-o`. Run `nice -n 15 pnpm --filter web gen:api` from the repository root after API changes. It imports FastAPI with uv, writes `apps/web/lib/openapi.json` and generates `apps/web/lib/schema.d.ts`. Both files belong in version control. Generation succeeded without a running server or database.
