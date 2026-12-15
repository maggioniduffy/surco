# Phase 07: Water balance and stress

## Goal

Estimate daily crop water demand and flag dryness. It combines Open-Meteo ET0 and rain with NDVI-derived Kc (ETc = Kc × ET0; net need = ETc − effective rain; 1 mm = 10 m³/ha). It computes an NDMI stress z-score against the same day-of-year (±7 days) in previous seasons, detects the driest sector of the field, and adds dryness alert settings. Everything is labelled as an estimate per `copy.md`.

## Read first

- `docs/design/copy.md` (status headline logic, estimate wording)
- `docs/design/components.md` (StatusHeadline, WaterBalanceBars, MetricGrid, alert settings sections)
- `docs/plan/00-overview.md` (Data model, API surface)
- `docs/plan/03-backend.md` (Verified section only)

## Tasks

- [ ] **Verify before coding** (record under Verified):
  - [ ] Open-Meteo daily variables for FAO-56 ET0 and precipitation, archive vs forecast endpoints, the timezone parameter, and the free-tier limits and non-commercial terms;
  - [ ] the Kc–NDVI linear form and its coefficients from a cited source (peer-reviewed, ideally for a crop and climate similar to Córdoba). Record the formula, the source and its validity range;
  - [ ] the effective rain method (e.g. USDA-SCS or the FAO fixed-percentage method) with its source.
- [ ] Daily weather completeness: fill `weather_daily` for the whole backfill range (reuse the phase 03 fetcher). Mark gaps; don't fill them silently.
- [ ] Daily NDVI: interpolate usable observations to a daily series (linear between observations, no extrapolation beyond a configurable gap such as 20 days, after which the value is null). Unit test it.
- [ ] Kc = a·NDVI + b (verified coefficients), clamped to the source's valid range. Labelled "estimated Kc" everywhere.
- [ ] ETc = Kc × ET0; effective rain by the verified method; net need = max(ETc − effective rain, 0) in mm and m³/ha (×10). Keep the signed daily balance too if `components.md` needs it.
- [ ] `GET /fields/{id}/water-balance?from=&to=`: daily and aggregated values in the shape the WaterBalanceBars spec needs.
- [ ] Stress z-score: for the selected date, z = (NDMI_mean − μ) / σ, where μ and σ come from usable NDMI observations in **previous seasons** within ±7 days of the same day-of-year. Require a minimum sample count (e.g. ≥ 4 observations across ≥ 2 seasons); below that, return the "not enough history" case from `copy.md`.
- [ ] Map z to the status categories and headline text **exactly** as `copy.md` defines them, implemented once in the backend (the frontend `copy.ts` only renders). Record where each threshold comes from.
- [ ] Driest sector: split the field into sectors (method per `components.md`/`copy.md` if specified; otherwise propose one and ask), compute the NDMI mean per sector from the grid, and report the lowest with its direction or label.
- [ ] `GET /fields/{id}/status?date=`: z-score, category, headline key, driest sector, sample size.
- [ ] Alert settings: `PUT /fields/{id}/alerts` stored in `fields.alert_settings` (thresholds per `components.md`). Alerts show in the app only (pending decision); the daily job evaluates them and records the state.
- [ ] Wire the frontend StatusHeadline, MetricGrid and WaterBalanceBars to the new endpoints, replacing their empty states.
- [ ] Tests: interpolation, Kc clamp, net need with rain > ETc, the z-score with insufficient history, category boundaries, and unit conversion (1 mm = 10 m³/ha).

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

_(empty: Open-Meteo variables/limits, Kc formula and source, effective rain method, season definition, reference ETc range)_
