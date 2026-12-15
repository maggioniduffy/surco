# Phase 00: Overview

## Goal

Give one reference for the architecture, stack, data model, API surface and key decisions. Later phases point here instead of repeating it. This phase has no build tasks; change this file only when the decisions log in `STATUS.md` records a change.

## Read first

- `docs/plan/STATUS.md` (decisions log)
- `docs/design/HANDOFF.md`

## Architecture

```
            ┌─────────────────────────── Browser ───────────────────────────┐
            │ Next.js (App Router, TS strict, Tailwind v4, Zustand)          │
            │  ├─ MapLibre GL JS + OpenFreeMap muted basemap                 │
            │  ├─ terra-draw (draw / edit field polygon)                     │
            │  ├─ grain-field canvas source (NDVI grid → grain)              │
            │  └─ SVG charts (d3-scale / d3-shape)                           │
            └───────────────┬───────────────────────────────────────────────┘
                            │ HTTPS JSON (CORS: frontend origin only)
            ┌───────────────▼─────────────── Oracle Cloud Free VM (k3s) ────┐
            │ FastAPI "worker" (Python 3.12, uv)                             │
            │  ├─ API: fields, observations, weather, grid, water balance    │
            │  ├─ background backfill (per field, idempotent)                │
            │  ├─ grid cache (rendered NDVI grids per field/date)            │
            │  └─ CLI entrypoint `surco-worker daily` ◄── k3s CronJob (daily)│
            └──────┬──────────────────────┬──────────────────────┬──────────┘
                   │ SQL (asyncpg/psycopg)│ STAC search + COG    │ HTTPS
            ┌──────▼──────┐     ┌─────────▼─────────┐   ┌────────▼────────┐
            │ PostGIS     │     │ Earth Search STAC │   │ Open-Meteo      │
            │ local Docker│     │ (or Planetary     │   │ archive +       │
            │ / Supabase  │     │ Computer) → S2 L2A│   │ forecast (ET0,  │
            │ free (prod) │     │ COGs on S3/Azure  │   │ rain) non-comm. │
            └─────────────┘     └───────────────────┘   └─────────────────┘
```

Request flow: when a field is created, its row is stored and a backfill job is enqueued. The backfill searches STAC for the date range, reads windowed COGs, masks with SCL, computes statistics and upserts `observations` rows. It also fetches weather and upserts `weather_daily`. The frontend polls the field status, then loads observations, weather and grids. The daily CronJob runs the same code for new dates on every field.

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js App Router, TypeScript strict, Tailwind v4, Zustand | pnpm |
| Map | MapLibre GL JS, terra-draw, OpenFreeMap basemap | check the OpenFreeMap terms (phase 06) |
| Charts | hand-written SVG with d3-scale and d3-shape | no chart library |
| API / worker | FastAPI, Python 3.12, uv | one image serves the API and the CLI jobs |
| Geo | pystac-client, rasterio (odc-stac optional), shapely, pyproj, numpy | |
| DB | PostGIS: Docker locally, Supabase free in prod | |
| Weather | Open-Meteo archive and forecast APIs | the free tier is **non-commercial only** |
| Hosting | Oracle Cloud Always Free + k3s; frontend on Cloudflare Pages or Vercel Hobby | see phase 08 |

## Data model

All geometry is stored in EPSG:4326. Area is computed in the field's UTM zone.

**`fields`**
| column | type | notes |
|---|---|---|
| id | `uuid` PK default `gen_random_uuid()` | |
| name | `text not null` | |
| geom | `geometry(Polygon, 4326) not null` | GiST index; validated with `ST_IsValid`; size-capped (see phase 03) |
| area_ha | `double precision not null` | computed in UTM on insert |
| utm_epsg | `integer not null` | from the centroid; used for reprojection |
| backfill_status | `text not null` | `pending` / `running` / `done` / `failed` |
| backfill_error | `text null` | |
| alert_settings | `jsonb not null default '{}'` | phase 07 |
| created_at, updated_at | `timestamptz not null default now()` | |

**`observations`**: one row per field per acquisition date, cloudy dates included so the UI can show them as not selectable.
| column | type | notes |
|---|---|---|
| id | `bigint generated always as identity` PK | |
| field_id | `uuid not null` FK → fields ON DELETE CASCADE | |
| obs_date | `date not null` | acquisition date (UTC) |
| scene_ids | `text[] not null` | every contributing item after deduplication |
| valid_fraction | `real not null` | 0–1, SCL-valid pixels / pixels in the buffered polygon |
| usable | `boolean not null` | `valid_fraction >= threshold` (about 0.70) |
| ndvi_mean, ndvi_p10, ndvi_p90 | `real null` | null when not usable |
| ndmi_mean, ndmi_p10, ndmi_p90 | `real null` | null when not usable |
| n_pixels | `integer not null` | valid pixel count |
| processing_baseline | `text null` | from the item properties (verify the key) |
| created_at | `timestamptz not null default now()` | |
| **unique** | `(field_id, obs_date)` | upsert target |

**`weather_daily`**
| column | type | notes |
|---|---|---|
| field_id | `uuid not null` FK → fields ON DELETE CASCADE | |
| day | `date not null` | local date (America/Argentina/Cordoba) |
| et0_mm | `real null` | FAO-56 reference ET (verify the variable name) |
| precip_mm | `real null` | |
| tmin_c, tmax_c | `real null` | optional context |
| source | `text not null` | `archive` / `forecast` |
| fetched_at | `timestamptz not null default now()` | |
| **unique / PK** | `(field_id, day)` | upsert target; `archive` overwrites `forecast` |

Grid cache storage is decided in phase 03 (disk cache on the worker volume or a table) and recorded in STATUS.md.

## API surface

The base path is `/api/v1`. All responses are JSON and all times are ISO 8601.

| Method & path | Phase | Purpose |
|---|---|---|
| `GET /health` | 03 | liveness, plus a DB check |
| `POST /fields` | 03 | create from GeoJSON Polygon + name → 201 with field; enqueues backfill |
| `GET /fields` | 03 | list fields (for the switcher) |
| `GET /fields/{id}` | 03 | field + backfill status |
| `DELETE /fields/{id}` | 03 | remove a field and its rows |
| `POST /fields/{id}/backfill` | 03 | (re)run backfill → 202; idempotent |
| `GET /fields/{id}/observations?from=&to=` | 03 | time series, including non-usable dates |
| `GET /fields/{id}/weather?from=&to=` | 03 | daily ET0 and rain |
| `GET /fields/{id}/grid?date=` | 03 | exactly as specified in `docs/design/grain-field.md` |
| `GET /fields/{id}/water-balance?from=&to=` | 07 | daily Kc, ETc, effective rain, net need (mm and m³/ha) |
| `GET /fields/{id}/status?date=` | 07 | stress z-score, status category per `copy.md`, driest sector |
| `PUT /fields/{id}/alerts` | 07 | dryness alert settings |

## Key decisions and why

- **Windowed COG reads, not full tiles.** A field is a few hundred metres across, so reading a window keeps each scene at kilobytes and makes $0 feasible.
- **Reproject the polygon to the scene's UTM**, not the raster to 4326. This avoids resampling the reflectance values.
- **Inward buffer of 10–20 m for statistics** keeps mixed edge pixels out. The grid for display uses the full polygon.
- **SCL classes 4, 5 and 7 are valid** (vegetation, not-vegetated, unclassified). Everything else is masked.
- **Store cloudy dates** as `usable = false`. The design shows them as visible but not selectable.
- **Same-day scenes from overlapping tiles are deduplicated** into one observation.
- **One Python image** serves both the API and the daily CronJob, so there is one code path for the computations.
- **Estimates, not measurements.** NDMI is a canopy moisture index and Kc-from-NDVI is an empirical model. Neither measures soil water, and the copy (`copy.md`) reflects that.
- **No auth in v1** (pending user). A field cap and polygon size limit protect the free VM.
- **No GitHub Actions.** All checks run locally with one command (phase 01).

## Out of scope

Anything not listed in phases 01–09: multi-user accounts, paid imagery, soil-moisture products, yield prediction, mobile apps.

## Verified

_(empty)_
