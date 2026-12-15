# Phase 03: Backend

## Goal

Turn the phase 02 pipeline into a FastAPI service backed by PostGIS. It creates fields, backfills them in the background, serves observations, weather and the NDVI grid exactly as `grain-field.md` specifies, and exposes a daily update job. All writes are idempotent upserts.

## Read first

- `docs/plan/00-overview.md` (Data model, API surface)
- `docs/design/grain-field.md` (the API data contract section only)
- `docs/plan/02-pipeline-v0.md` (Verified section only)

## Tasks

- [ ] Collection: check that Earth Search `sentinel-2-c1-l2a` covers the full backfill range for tile 20JML. If it does, use it only and drop the phase 02 legacy-collection substitution. Rerun the phase 02 pivot through the new code and record any difference under Verified.
- [ ] Settings via `pydantic-settings` from env. Fail fast on a missing `DATABASE_URL`.
- [ ] DB layer: connection pool, plus repository functions for fields, observations and weather. Upserts use `INSERT … ON CONFLICT (field_id, obs_date|day) DO UPDATE`.
- [ ] `POST /fields`: validate a GeoJSON Polygon (valid, single ring, not self-intersecting, inside a configurable bbox around Córdoba, area within limits such as 1–2,000 ha). Compute `utm_epsg` and `area_ha`, insert, enqueue the backfill, and return 201.
- [ ] Field cap (configurable, e.g. 50) to protect the free VM. Return 429 or 409 with a clear message when it's reached.
- [ ] `GET /fields`, `GET /fields/{id}`, `DELETE /fields/{id}`.
- [ ] Background backfill: an in-process task queue (FastAPI `BackgroundTasks` or an asyncio worker with a DB-backed status). Rerunning it never duplicates rows. Set `backfill_status` and `backfill_error`. Run the CPU and IO-heavy raster work in a thread or process pool so the API stays responsive.
- [ ] Backfill range: N past seasons (configurable; the stress baseline in phase 07 needs at least 2–3 previous seasons). Record N in the decisions log.
- [ ] Weather fetch (basic): Open-Meteo archive for history plus forecast for recent days → `weather_daily`. Verify the variable names (`et0_fao_evapotranspiration`, `precipitation_sum` or similar) and the timezone parameter before coding. Phase 07 builds on this.
- [ ] `GET /fields/{id}/observations?from=&to=` and `GET /fields/{id}/weather?from=&to=`, with Pydantic response models.
- [ ] `GET /fields/{id}/grid?date=`: response shape, resolution, encoding, nodata and error cases **exactly** as in `grain-field.md`. Built from the same windowed read as the statistics, over the full polygon (no inward buffer) unless `grain-field.md` says otherwise. Non-usable dates return what the contract specifies.
- [ ] Grid caching: grids are immutable per (field, date, pipeline version). Decide disk cache vs a DB table, record the decision, add a cache key with the pipeline version, and send HTTP `Cache-Control` / `ETag`.
- [ ] Daily job: a CLI entrypoint (`surco-worker daily`) that, for every field, searches new dates since the last observation (with a few days of overlap for late items), upserts observations, refreshes weather and warms grids. It is safe to run twice.
- [ ] CORS restricted to `CORS_ORIGINS`. Basic per-IP rate limit on `POST /fields` and `/grid`.
- [ ] Structured logging (JSON), with a request ID.
- [ ] Tests: API tests against the docker PostGIS (a separate test DB), with the STAC/COG layer mocked by recorded fixtures. Idempotency test (backfill twice → same row count). Contract test for `/grid` against the `grain-field.md` examples.

## Acceptance criteria

- Creating the phase 02 pivot through `POST /fields` produces a backfill that ends `done`, with observations matching the phase 02 CSV (within float tolerance).
- Running the backfill or daily job twice leaves row counts unchanged.
- `/grid` responses validate against the contract in `grain-field.md`, and a cached second request is measurably faster.
- Invalid polygons, out-of-area polygons and the field cap return clear 4xx errors.
- The OpenAPI docs render, and the check command passes.

## Out of scope

Water balance, Kc, stress z-score and alerts (phase 07). Frontend. Deployment.

## Gotchas

- Rasterio/GDAL calls block. Never run them on the event loop.
- Upsert keys must be exactly the unique keys from `00-overview.md`, or idempotency breaks silently.
- Open-Meteo archive data lags by a few days. Let `archive` rows overwrite `forecast` rows, never the reverse.
- The Open-Meteo free tier is **non-commercial**, with daily request limits. Batch by date range and don't refetch history daily.
- STAC items can be reprocessed (new baseline). The dedupe rule from phase 02 must also apply across runs.

## Verified

_(empty: Open-Meteo variable names and endpoints, timezone handling, grid encoding decisions)_
