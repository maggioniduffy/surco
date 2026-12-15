# Phase 02: Pipeline v0

## Goal

Build a standalone script that, for one hardcoded field, produces a clean NDVI/NDMI time series from Sentinel-2 L2A and writes a CSV and a quick plot. The field is a center-pivot near Córdoba, so the irrigated circle and the dryland around it give an obvious contrast. This proves the science and the I/O before any API exists.

## Read first

- `docs/plan/00-overview.md` (Key decisions, `observations` table)
- `docs/plan/STATUS.md` (pending STAC provider decision)

## Tasks

- [x] **Pick the field.** Find a real center pivot within about 100 km of Córdoba city using public imagery. Record its centre, a polygon (GeoJSON, EPSG:4326) and the source under Verified. Also draw a second, adjacent dryland polygon for contrast. Don't make up coordinates.
- [x] **Verify before coding** (record each under Verified):
  - [x] the STAC endpoint and collection ID (Earth Search `sentinel-2-c1-l2a` or `sentinel-2-l2a`, or Planetary Computer `sentinel-2-l2a`);
  - [x] the asset keys for red (B04), NIR (B08), SWIR 1.6 µm (B11) and SCL, read from a real item over the field;
  - [x] the processing baseline property key, and whether the collection already removes the **baseline 04.00 offset** (BOA_ADD_OFFSET −1000 for scenes from 2022‑01‑25 onwards) or the script must apply it. Also the scale factor (1/10000);
  - [x] the tile/grid and date properties used for deduplication;
  - [x] whether reads need URL signing (Planetary Computer does; the `planetary-computer` package is free).
- [x] `services/worker/src/surco_worker/pipeline/` modules (pure functions, unit-testable):
  - [x] `search`: pystac-client search by the field bbox and date range, with an optional `eo:cloud_cover` prefilter (loose, e.g. < 80%). The per-field mask decides.
  - [x] `geometry`: UTM EPSG from the centroid; reproject the polygon to **the scene's CRS** with pyproj/shapely; apply an inward buffer of 10–20 m (configurable, default 15 m) for statistics.
  - [x] `read`: windowed COG reads with rasterio over the buffered polygon bounds. B04/B08 at 10 m; B11 and SCL at 20 m, resampled to the 10 m grid (nearest for SCL, bilinear or nearest for B11; record the choice).
  - [x] `mask`: polygon rasterized mask AND SCL ∈ {4, 5, 7}.
  - [x] `indices`: apply the offset/scale per the verified rule; NDVI = (B08−B04)/(B08+B04); NDMI = (B08−B11)/(B08+B11). Guard against division by zero and clip to [−1, 1].
  - [x] `stats`: valid fraction; if < ~0.70 mark the date not usable; otherwise mean, p10 and p90 for both indices, plus the pixel count.
  - [x] `dedupe`: same acquisition date from overlapping tiles (or reprocessed items) → one observation. Prefer the item with the most valid pixels, then the newest processing baseline. Record the rule.
- [x] `scripts/pipeline_v0.py` (or `uv run surco-pipeline-v0`): runs the hardcoded field over the last 2–3 seasons and writes `data/out/pivot_v0.csv` (git-ignored) with columns matching the `observations` table.
- [x] Quick plot (matplotlib, dev dependency only): NDVI and NDMI mean with the p10–p90 band, cloudy dates marked, pivot vs dryland. Saved as PNG under `data/out/`.
- [x] Unit tests on synthetic arrays: masking, offset handling (before and after the baseline change), dedupe, the valid-fraction threshold, and the buffer shrinking the pixel count.

## Acceptance criteria

- The script runs end to end from a clean env with `uv run`, with no credentials (or only free signing).
- The CSV has one row per acquisition date, with no duplicate dates, and cloudy dates present with `usable = false`.
- The plot shows the irrigated pivot clearly greener (NDVI) and moister (NDMI) than the dryland in the summer season. This is a visual check; describe it in the session log.
- NDVI values across the 2022‑01‑25 baseline change show no step jump (the offset is handled). Show one before/after pair under Verified.
- Unit tests pass, and the check command passes.
- Every API detail used is listed under Verified with its source.

## Out of scope

Database writes, FastAPI, grids for the map, weather, scheduling.

## Gotchas

- Sentinel-2 tiles overlap near the UTM zone boundaries. Córdoba sits near the 20S/21S edge, so one field can appear in tiles with **different CRSs**. Always reproject the polygon per item.
- SCL is 20 m. Resampling it to 10 m with anything but nearest corrupts class values.
- The `eo:cloud_cover` metadata is per tile, not per field. Never use it as the final filter.
- Reading via `/vsicurl/` without `GDAL_DISABLE_READDIR_ON_OPEN=EMPTY_DIR` and similar settings is slow. Set GDAL env options for COG reads and record them.
- Egress: Earth Search COGs are in a public AWS bucket. Keep reads windowed and never download full tiles.
- Use real acquisition dates in UTC. Don't fill gaps.

## Verified

### Field selection · 2026-12-15

I inspected October 2025 Sentinel-2 NDVI windows north and northeast of Córdoba. Tile 20JML showed a cluster of green circles against rectangular parcels. In [S2B_20JML_20251023_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20JML_20251023_0_L2A), the 600 × 600 B04/B08 window starting at column 740, row 3550 shows a complete circle around local pixel (324, 289). Its centre is **−63.9371783, −31.0755298** (longitude, latitude), about 44 km northeast of Córdoba. The comparison rectangle immediately south spans local columns 305–395 and rows 365–440. The shape and vegetation contrast support the irrigation interpretation. Management and crop type are unconfirmed.

[NDVI preview](../progress/phase-02/pivot-preview.png) · North up, 10 m per pixel. The preview uses NDVI clipped to 0–1 for display only.

The script traces the circle with a 650 m radius and 16 sides centred on (410600, 6561650) in EPSG:32720. The following GeoJSON uses EPSG:4326, rounded to seven decimals.

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {"name": "Pivot"},
      "geometry": {"type": "Polygon", "coordinates": [[
        [-63.9303651,-31.0755791],[-63.9309056,-31.0778196],
        [-63.9324011,-31.0797114],[-63.9346240,-31.0809666],
        [-63.9372358,-31.0813940],[-63.9398389,-31.0809287],
        [-63.9420368,-31.0796413],[-63.9434950,-31.0777281],
        [-63.9439914,-31.0754801],[-63.9434507,-31.0732398],
        [-63.9419550,-31.0713481],[-63.9397323,-31.0700930],
        [-63.9371208,-31.0696656],[-63.9345180,-31.0701309],
        [-63.9323202,-31.0714181],[-63.9308619,-31.0733312],
        [-63.9303651,-31.0755791]
      ]]}
    },
    {
      "type": "Feature",
      "properties": {"name": "Dryland"},
      "geometry": {"type": "Polygon", "coordinates": [[
        [-63.9298688,-31.0892068],[-63.9298029,-31.0824403],
        [-63.9392372,-31.0823720],[-63.9393038,-31.0891384],
        [-63.9298688,-31.0892068]
      ]]}
    }
  ]
}
```

### Earth Search · 2026-12-15

- [Earth Search v1](https://earth-search.aws.element84.com/v1) · `/search`, collection `sentinel-2-l2a`, WGS84 `bbox`, UTC `datetime` interval, 50 items per page. Optional `eo:cloud_cover` less-than filter disabled for the reference run to keep cloudy acquisitions.
- The preview item above has `grid:code=MGRS-20JML`, `datetime=2025-10-23T14:31:17.546000Z` and `proj:epsg=32720` (normalized by PySTAC to `proj:code=EPSG:32720`). Group by UTC date across grids. Keep the most SCL-valid pixels, then the highest numeric `s2:processing_baseline`, then lexicographically greatest ID on a tie. Only the winning ID contributes.
- The same item's unsigned HTTPS assets on `sentinel-cogs.s3.us-west-2.amazonaws.com` are `red` (B04, 10 m), `nir` (B08, 10 m), `swir16` (B11, 20 m) and `scl` (SCL, 20 m). Anonymous window reads succeeded. Both 20 m layers use nearest-neighbour resampling on the aligned 10 m grid.
- Reflectance uses `raster:bands` scale 0.0001. [S2B_20JML_20220122_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20JML_20220122_0_L2A) has baseline 03.01, offset 0. [S2B_20JML_20220129_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20JML_20220129_0_L2A) has 04.00, offset −0.1 and `earthsearch:boa_offset_applied=false`, so subtract 1000 DN before scaling. The preview item has 05.11 and `earthsearch:boa_offset_applied=true` despite a −0.1 band offset. Skip subtraction when the flag is true. The baseline and flag govern each acquisition, including reprocessing.
- Each field is projected to the item CRS and buffered inward 15 m. One enclosing window snaps outward to the 20 m grid. The denominator counts buffered pixel centres. Classes 4, 5 and 7 are valid. A fraction below 0.70 leaves all six statistics empty. Zero denominators are excluded from the affected index.
- GDAL uses `GDAL_DISABLE_READDIR_ON_OPEN=EMPTY_DIR`, `CPL_VSIL_CURL_ALLOWED_EXTENSIONS=.tif`, `CPL_VSIL_CURL_USE_HEAD=NO`, `GDAL_HTTP_MAX_RETRY=3`, `GDAL_HTTP_RETRY_DELAY=2`, `GDAL_HTTP_TIMEOUT=45`, `GDAL_CACHEMAX=128` MiB (134217728 bytes in Rasterio). One scene at a time, four independent band windows.

### Reproduce

From the repository root, with no credentials or database, run

```sh
UV_CONCURRENT_BUILDS=1 UV_CONCURRENT_INSTALLS=2 RAYON_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 GDAL_CACHEMAX=128 \
  nice -n 15 uv run --project services/worker --locked scripts/pipeline_v0.py
```

Use `--resume` only to reuse completed scene summaries in `data/out/v0-scenes/` with the same fields and processing rules. The pivot and dryland CSVs have separate stable local UUIDs and PostgreSQL array literals for scene IDs. The database supplies `id` and `created_at` on insertion. The historical check is separate from the two-year series.

### Collection cross-check and processing transition · 2026-12-15

In early 2025 several legacy scenes saturated near NDVI 1 after following their BOA flag. I compared the same unsigned 30 × 30 B04 window at column 1050, row 3820 in [S2B_20JML_20250307_0_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_20JML_20250307_0_L2A) and [S2B_T20JML_20250307T142848_L2A](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a/items/S2B_T20JML_20250307T142848_L2A). Median DN was 186 versus 1186. All 900 differences were exactly 1000, evidence that the legacy COG was already corrected despite the false flag.

For the 16 false-flag items from 2025-01-21 through 2025-03-09, the script substitutes Earth Search `sentinel-2-c1-l2a` using identical `datetime` and `grid:code`. The example timestamp is 2025-03-07T14:31:20.561Z on MGRS-20JML. Collection 1 uses the same four asset keys and resolutions, `proj:epsg=32720`, baseline 05.11, no BOA flag and raw spectral DN with scale 0.0001 and offset −0.1. The pipeline subtracts 1000 once. These public HTTPS assets on `e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com` require no signing.

The 2022 check uses the legacy collection. The nearest usable pivot means on either side were **0.3479** on January 17 (S2A_20JML_20220117_0_L2A, 03.01) and **0.6438** on January 29 (S2B_20JML_20220129_0_L2A, 04.00), both with 12,308 valid pixels. The slope over those 12 days was +0.0247/day, close to +0.0259/day from January 14 (0.2702) to January 17. February 1 reached 0.6746 and February 3 reached 0.6656. This is consistent with continued green-up. The four intervening acquisitions failed the mask, so the data cannot rule out a short-lived change on January 25 itself.

### Results · 2026-12-15

- The 2024-12-15 through 2026-12-15 query returned 350 items. Each field has 317 unique, ascending UTC dates from 2024-12-17 through 2026-12-14. `data/out/pivot_v0.csv` has 166 usable and 151 rejected dates. `data/out/dryland_v0.csv` has 163 usable and 154 rejected dates. `data/out/baseline_v0.csv` has five usable and four rejected dates. A CSV readback verified the cutoff, empty rejected statistics and all usable values within [−1, 1].
- [Time series](../progress/phase-02/pivot_v0.png) · Across seven jointly usable February 2025 acquisitions, pivot versus dryland mean NDVI was 0.856 versus 0.824 and NDMI was 0.373 versus 0.254. On February 10 the contrast was especially clear (0.881 versus 0.770 and 0.404 versus 0.200). The pivot also led in January 2026, but the lines converge and NDMI reverses in February 2026. The strongest sustained contrast occurs in spring. The plot supports a seasonal contrast without establishing irrigation as the cause.
- Synthetic tests first failed at collection because the pipeline package did not exist, then all eight passed. `make check` exited 0, including the web build, Ruff lint and formatting, strict mypy on 11 source files and nine passing tests.
- A fresh locked uv environment reran the search and exports with `--resume`, rereading the January 29, 2022, March 7, 2025 and October 23, 2025 windows and reusing other completed summaries. SHA-256 matched for all three CSVs and the plot. The original data run resumed after an interruption at item 317.
