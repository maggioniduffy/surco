# Phase 03: Backend

## Goal

Turn the phase 02 pipeline into a FastAPI service backed by PostGIS. It creates fields, backfills them in the background, serves observations, weather and the NDVI grid exactly as `grain-field.md` specifies, and exposes a daily update job. All writes are idempotent upserts.

## Read first

- `docs/plan/00-overview.md` (Data model, API surface)
- `docs/design/grain-field.md` (the API data contract section only)
- `docs/plan/02-pipeline-v0.md` (Verified section only)

## Tasks

- [x] Collection: check that Earth Search `sentinel-2-c1-l2a` covers the full backfill range for tile 20JML. If it does, use it only and drop the phase 02 legacy-collection substitution. Rerun the phase 02 pivot through the new code and record any difference under Verified.
- [x] Settings via `pydantic-settings` from env. Fail fast on a missing `DATABASE_URL`.
- [x] DB layer: connection pool, plus repository functions for fields, observations and weather. Upserts use `INSERT … ON CONFLICT (field_id, obs_date|day) DO UPDATE`.
- [x] `POST /fields`: validate a GeoJSON Polygon (valid, single ring, not self-intersecting, inside a configurable bbox around Córdoba, area within limits such as 1–2,000 ha). Compute `utm_epsg` and `area_ha`, insert, enqueue the backfill, and return 201.
- [x] Field cap (configurable, e.g. 50) to protect the free VM. Return 429 or 409 with a clear message when it's reached.
- [x] `GET /fields`, `GET /fields/{id}`, `DELETE /fields/{id}`.
- [x] Background backfill: an in-process task queue (FastAPI `BackgroundTasks` or an asyncio worker with a DB-backed status). Rerunning it never duplicates rows. Set `backfill_status` and `backfill_error`. Run the CPU and IO-heavy raster work in a thread or process pool so the API stays responsive.
- [x] Backfill range: N past seasons (configurable; the stress baseline in phase 07 needs at least 2–3 previous seasons). Record N in the decisions log.
- [x] Weather fetch (basic): Open-Meteo archive for history plus forecast for recent days → `weather_daily`. Verify the variable names (`et0_fao_evapotranspiration`, `precipitation_sum` or similar) and the timezone parameter before coding. Phase 07 builds on this.
- [x] `GET /fields/{id}/observations?from=&to=` and `GET /fields/{id}/weather?from=&to=`, with Pydantic response models.
- [x] `GET /fields/{id}/grid?date=`: response shape, resolution, encoding, nodata and error cases **exactly** as in `grain-field.md`. Built from the same windowed read as the statistics, over the full polygon (no inward buffer) unless `grain-field.md` says otherwise. Non-usable dates return what the contract specifies.
- [x] Grid caching: grids are immutable per (field, date, pipeline version). Decide disk cache vs a DB table, record the decision, add a cache key with the pipeline version, and send HTTP `Cache-Control` / `ETag`.
- [x] Daily job: a CLI entrypoint (`surco-worker daily`) that, for every field, searches new dates since the last observation (with a few days of overlap for late items), upserts observations, refreshes weather and warms grids. It is safe to run twice.
- [x] CORS restricted to `CORS_ORIGINS`. Basic per-IP rate limit on `POST /fields` and `/grid`.
- [x] Structured logging (JSON), with a request ID.
- [x] Tests: API tests against the docker PostGIS (a separate test DB), with the STAC/COG layer mocked by recorded fixtures. Idempotency test (backfill twice → same row count). Contract test for `/grid` against the `grain-field.md` examples.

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

### Provider checks · 2026-12-15

- [Earth Search](https://earth-search.aws.element84.com/v1/search?collections=sentinel-2-c1-l2a&bbox=-63.944,-31.082,-63.93,-31.069&datetime=2023-07-01T00:00:00Z/2026-12-15T23:59:59Z) returned 563 Collection 1 items, all MGRS-20JML, on 530 UTC dates from July 1, 2023 through December 14, 2026. Maximum gap was five days. Use C1 exclusively for the current July–June season plus three complete previous seasons.
- Live GETs for December 8–9 at the pivot on [archive](https://archive-api.open-meteo.com/v1/archive) and [forecast](https://api.open-meteo.com/v1/forecast) with `timezone=America/Argentina/Cordoba` returned UTC−03 and daily `et0_fao_evapotranspiration` (FAO-56 reference ET, mm), `precipitation_sum` (mm), `temperature_2m_min` and `temperature_2m_max` (°C). See [archive docs](https://open-meteo.com/en/docs/historical-weather-api) and [forecast docs](https://open-meteo.com/en/docs).
- [Free access](https://open-meteo.com/en/pricing) is non-commercial only, limited to 600 calls/minute, 5,000/hour, 10,000/day and 300,000/month. Long ranges can count as multiple calls.

### Implementation decisions · 2026-12-15

- `PREVIOUS_SEASONS=3` (minimum 2). Recheck a five-day observation overlap and ten recent days of weather on daily updates. A DB conflict guard preserves archive rows. Skip existing winning IDs only when the processing baseline is unchanged.
- Use a Postgres table for grids. The API and CLI share one cache without another volume, and the observation FK removes cached bytes on deletion. The key is (field, UTC date, pipeline version). A changed winning scene invalidates that date in the observation transaction. ETags hash the exact JSON bytes.
- Use the complete field with 300 m of context on a 20 m aligned UTM bounding box. Keep 10 m cells until the display window exceeds 14,400 cells, then reduce both dimensions proportionally using nearest-neighbour reads. The payload stays below 100 KB including base64 and JSON. Statistics still use the original buffered 10 m pipeline. Row-major little-endian Float32 NDVI preserves valid context outside the polygon, NaN marks invalid cells, Uint8 marks polygon centres, and validPct counts valid centres inside the full field. Bounds are WGS84 TL, TR, BR, BL. Prefetch the nearest usable dates before and after selection.
- The contract gives no explicit error codes. Missing fields and absent acquisitions return 404, unusable acquisitions return 409, malformed dates and invalid polygons return 422, and capacity or rate limits return 429.
- The recorded fixtures are 8 × 8 windows around the pivot (EPSG:32720 bounds 410560, 6561600, 410640, 6561680) with selected C1 metadata. Tests tile these samples over mock windows and mask one edge to check NaN encoding. The two December 4 acquisitions exercise same-day selection.

### Network failure and recovery · 2026-12-15

The first run reached 44 observations before a STAC connection closed after a long idle period. Inspected installed pystac-client 0.9.1 [Client.open](https://pystac-client.readthedocs.io/en/stable/api.html#pystac_client.Client.open) and [StacApiIO](https://pystac-client.readthedocs.io/en/stable/api.html#pystac_client.stac_api_io.StacApiIO). Client.open accepts a connect/read timeout pair. StacApiIO.request passes it to Session.send for GET and POST, including search pages. Set (10, 35) seconds and disable adapter retries with max_retries=None so one three-attempt budget covers the entire request, including the body. Retry transient failures after 1 and 2 seconds. Collect metadata pages together before raster processing. Open-Meteo uses 10 s connect and 60 s read with the same backoff.

Rasterio wraps both open and read in the GDAL environment. [GDAL 3.12.2 HTTP settings](https://gdal.org/en/stable/user/configoptions.html#networking-options) bound each COG transfer to 45 s with 10 s to connect, one internal HTTP retry, and up to three attempts per band. A local stalled HTTP server reproduced the missing STAC timeout before the fix. The integration test now observes three requests and a failed field with an explicit STAC timeout message before the server responds.

### Acceptance evidence · 2026-12-15

- The phase 02 Polygon posted to `/api/v1/fields` returned 201, EPSG:32720 and 129.3467 ha. After the interrupted first run, POST backfill returned 202 and resumed on the same field. Final status was `done` with 530 observations (271 usable) and 1,264 weather rows. Two real `surco-worker daily` runs exited 0 and each left those counts unchanged.
- **One exception to CSV float tolerance.** All 317 reference dates overlap, with identical usable flags (166 true), valid pixel counts and valid fractions within 3.2 × 10⁻⁸. Of these, 316 match all numeric fields within 10⁻⁶. The single exception, April 13, 2025, has maximum absolute difference 0.01090225 in NDMI p90 (0.34149163 → 0.33058938). The differences in NDVI and NDMI means are 0.00069874 and 0.00483618 respectively.
- The [legacy search](https://earth-search.aws.element84.com/v1/search?collections=sentinel-2-l2a&bbox=-63.944,-31.082,-63.93,-31.069&datetime=2025-04-13T00:00:00Z/2025-04-13T23:59:59Z) returned only S2A. I reread both C1 scenes. `S2A_T20JML_20250413T142048_L2A` reproduces all six reference statistics exactly. `S2B_T20JML_20250413T142054_L2A` ties at 12,308 valid pixels and baseline 05.11, then wins by the phase 02 lexicographic ID rule. Kept the C1 winner. Strict all-date equality remains unmet.
- [Grid debug render](../progress/phase-03/grid.png) for December 4, 2026. A cold request took 8.949673 s and the cached request took 0.011535 s. Both returned identical 95,455-byte JSON, 120 × 119 cells, 100% valid. Postgres also held both neighbouring grids. [OpenAPI in Chrome](../progress/phase-03/openapi.png).
- RED → GREEN on separate Compose PostGIS `surco_test`. The original API lacked request IDs, field routes and backfill jobs. Tests now exercise 422 for crossing, out-of-region and area-limit violations, 429 at capacity, idempotent observation and weather keys, archive priority, daily repeats and grid encoding. Additional failures reproduced oversized grid JSON, missing neighbouring grids, skipped same-ID baseline changes, interrupted running status and a stalled STAC request. All now pass.
- `make check` exited 0. Web lint, type checking and build passed. Ruff passed, 17 files formatted, strict mypy clean on 15 source files, pytest 27 passed with one Starlette TestClient deprecation warning for httpx. Added only psycopg-pool 3.3.4.
