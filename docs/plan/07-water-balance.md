# Phase 07: Water balance and stress

## Goal

Estimate daily crop water demand and flag dryness. It combines Open-Meteo ET0 and rain with NDVI-derived Kc (ETc = Kc × ET0; net need = ETc − effective rain; 1 mm = 10 m³/ha). It computes an NDMI stress z-score against the same day-of-year (±7 days) in previous seasons, detects the driest sector of the field, and adds dryness alert settings. Everything is labelled as an estimate per `copy.md`.

## Read first

- `docs/design/copy.md` (status headline logic, estimate wording)
- `docs/design/components.md` (StatusHeadline, WaterBalanceBars, MetricGrid, alert settings sections)
- `docs/plan/00-overview.md` (Data model, API surface)
- `docs/plan/03-backend.md` (Verified section only)

## Tasks

- [x] **Verify before coding** (record under Verified):
  - [x] Open-Meteo daily variables for FAO-56 ET0 and precipitation, archive vs forecast endpoints, the timezone parameter, and the free-tier limits and non-commercial terms;
  - [x] the Kc–NDVI linear form and its coefficients from a cited source (peer-reviewed, ideally for a crop and climate similar to Córdoba). Record the formula, the source and its validity range;
  - [x] the effective rain method (e.g. USDA-SCS or the FAO fixed-percentage method) with its source.
- [x] Daily weather completeness: fill `weather_daily` for the whole backfill range (reuse the phase 03 fetcher). Mark gaps; don't fill them silently.
- [x] Daily NDVI: interpolate usable observations to a daily series (linear between observations, no extrapolation beyond a configurable gap such as 20 days, after which the value is null). Unit test it.
- [x] Kc = a·NDVI + b (verified coefficients), clamped to the source's valid range. Labelled "estimated Kc" everywhere.
- [x] ETc = Kc × ET0; effective rain by the verified method; net need = max(ETc − effective rain, 0) in mm and m³/ha (×10). Keep the signed daily balance too if `components.md` needs it.
- [x] `GET /fields/{id}/water-balance?from=&to=`: daily and aggregated values in the shape the WaterBalanceBars spec needs.
- [x] Stress z-score: for the selected date, z = (NDMI_mean − μ) / σ, where μ and σ come from usable NDMI observations in **previous seasons** within ±7 days of the same day-of-year. Require a minimum sample count (e.g. ≥ 4 observations across ≥ 2 seasons); below that, return the "not enough history" case from `copy.md`.
- [x] Map z to the status categories and headline text **exactly** as `copy.md` defines them, implemented once in the backend (the frontend `copy.ts` only renders). Record where each threshold comes from.
- [x] Driest sector: split the field into sectors (method per `components.md`/`copy.md` if specified; otherwise propose one and ask), compute the NDMI mean per sector from the grid, and report the lowest with its direction or label.
- [x] `GET /fields/{id}/status?date=`: z-score, category, headline key, driest sector, sample size.
- [x] Alert settings: `PUT /fields/{id}/alerts` stored in `fields.alert_settings` (thresholds per `components.md`). Alerts show in the app only (pending decision); the daily job evaluates them and records the state.
- [x] Wire the frontend StatusHeadline, MetricGrid and WaterBalanceBars to the new endpoints, replacing their empty states.
- [x] Tests: interpolation, Kc clamp, net need with rain > ETc, the z-score with insufficient history, category boundaries, and unit conversion (1 mm = 10 m³/ha).

## Acceptance criteria

- For the pivot, the summer-season ETc and net need fall in a plausible range for the region, compared against a cited reference value recorded under Verified.
- The z-score uses only previous seasons and ±7 days of day-of-year, which a unit test proves with a synthetic history.
- Every number in the UI is labelled as an estimate per `copy.md`, and nothing claims to measure soil water.
- Status categories match `copy.md` exactly for boundary values.
- The check command passes.

## Out of scope

Soil water balance or bucket models, irrigation scheduling advice, email or push notifications (pending user decision), crop-specific calendars.

## Gotchas

- Kc-from-NDVI relations are crop- and region-specific. One generic linear form is an approximation; say so in the UI per `copy.md`.
- Day-of-year wraps at the year boundary, and the southern-hemisphere summer season spans two calendar years. Define "season" explicitly (e.g. July–June) and record it.
- ET0 from Open-Meteo is modelled, not measured.
- Don't compute z from fewer samples than the minimum; noise will create false alarms.

## Verified

### Weather and season · 2026-12-15

- Both [historical weather](https://open-meteo.com/en/docs/historical-weather-api) and [forecast](https://open-meteo.com/en/docs) accept `daily=et0_fao_evapotranspiration,precipitation_sum`. The first is modelled FAO-56 Penman–Monteith reference ET for well-watered grass (mm/day). The second totals rain, showers and snowfall in mm of water per day. Supply `timezone=America/Argentina/Cordoba` for local daily boundaries (UTC−03 at the [phase 03 pivot](03-backend.md#verified)).
- [Archive](https://open-meteo.com/en/docs/historical-weather-api) (`https://archive-api.open-meteo.com/v1/archive`) covers historical dates from 1940 with ERA5, with no forecast horizon. Availability depends on the model. ERA5 and ERA5-Land lag five days. [Forecast](https://open-meteo.com/en/docs) (`https://api.open-meteo.com/v1/forecast`) supports up to 92 previous days (`past_days`) and up to 16 forecast days including today (`forecast_days`, default seven).
- [Free API terms](https://open-meteo.com/en/terms) and [pricing](https://open-meteo.com/en/pricing) restrict free access to non-commercial use. Attribute Open-Meteo under CC BY 4.0. Stay below 600 calls/minute, 5,000/hour, 10,000/day and 300,000/month. Long date ranges can count as multiple calls.
- [Phase 03 fetcher](../../services/worker/src/surco_worker/jobs.py#L28-L77) matches both endpoints, variables and timezone. It also requests daily minimum and maximum 2 m temperatures. [Backfill](../../services/worker/src/surco_worker/jobs.py#L111-L121) requests forecast from today minus ten days through today, then archive from season history through yesterday. Daily refresh limits the archive request to the recent overlap. Rows missing ET0 or precipitation are skipped, so check missing dates explicitly. A season runs **July 1 through June 30** inclusive in Córdoba local time. November–March belongs to one season.

### Estimated Kc · 2026-12-15

Use **Kc = 1.2395 × NDVI + 0.0583** from [Reyes González et al. (2019), Figs. 4–5, pp. 284–285](https://www.scielo.org.mx/pdf/tl/v37n3/2395-8030-tl-37-03-279.pdf#page=6). The authors fitted Landsat NDVI to grass-reference FAO-56 Kc for subsurface drip-irrigated forage maize in Matamoros, Coahuila, Mexico (very dry climate). Prefer the 2012 satellite fit (Fig. 5, lower right, R² = 0.9917) for a satellite input. It had a stronger in-sample fit than the 2011 satellite regression (R² = 0.9159).

The 2012 satellite series started at **0.13** and peaked at **0.76**. Use that observed interval as the application domain. Clamp estimated Kc to **[0.219435, 1.00032]**, calculated by evaluating the line at those endpoints. These are derived bounds. The [paper](https://doi.org/10.28940/terra.v37i3.485) gives no formal extrapolation rule or validation for Sentinel-2, Córdoba or other crops. Treat this as a proxy.

### Effective rain · 2026-12-15

Use the [FAO CROPWAT fixed-percentage method, Appendix 2](https://www.aciar.gov.au/sites/default/files/legacy/tr_87_web.pdf#page=30), **Pe = f × P**. Adopt **f = 0.80** as a provisional assumption following the [on-farm water management manual, p. 58](https://imiset.gov.et/media/National_OFWM__Manual_Final_NCo8HrZ.pdf#page=58). Its guidance concerns monthly rainfall, particularly below 100 mm/month. No local daily calibration was verified.

Apply the fraction to each day's precipitation in mm. This linear method preserves rain timing and gives the same weekly effective rain as multiplying the complete weekly total by 0.80. For weekly shortfall use `max(sum(ETc) − sum(Pe), 0)` once per week. Summing clipped daily deficits loses the offset from wetter days.

### Summer plausibility check · 2026-12-15

[Rivetti (2006), Table 3, Río Cuarto, Córdoba](https://tecnoriegovalley.com.ar/uploads/produccion-de-maiz-en-diferentes-regimenes-de-riego-3225.pdf#page=7) reports **559–587 mm ETc** by water balance and **300–360 mm irrigation applied** across irrigated maize treatments T1–T4 for the crop cycle sown October 1, 2001. Compare complete November–March pivot estimates against these magnitudes and report coverage. The windows differ, and applied irrigation depends on soil storage and management. Use it only as context for estimated net need. An exact November–March net requirement for this pivot remains unverified.

### Acceptance evidence · 2026-12-15

- Pivot Nov–Mar estimated ETc / net need (mm): 2023–24 425.0 / 318.6, 2024–25 615.0 / 472.2, 2025–26 549.9 / 403.4, all 151–152 days with weather. Rivetti (2006) irrigated maize ETc 559–587 mm per crop cycle: same magnitude (different window, proxy Kc).
- Thresholds: status categories from `docs/design/copy.md` (Status headline); driest sector 0.03 below the field mean and ≥ 10% of clear pixels (user decision 2026-12-15).
- Previous seasons only, ±7 days with year wrap: `services/worker/tests/test_status.py` synthetic history; boundaries at z = −1 and −0.5 tested.
- `make check` green: 78 web, 62 backend tests. Independent verifier: S1–S10 and S13 passed; the alert race and estimate labels it found are fixed.
