# Phase 07 water balance and stress
Objective: daily crop water demand estimates, NDMI stress status, driest sector and dryness alerts, wired into the dashboard. Branch `feat/surco-v1`. Delivery: one commit per task on the branch, no push/PR (user). Runners: `make check` (ruff, pytest, Biome, tsc, Vitest); `nice -n 15`, checks sequential.
Source of truth for wording: `docs/plan/07-water-balance.md`, `docs/design/copy.md`, `docs/design/components.md` (read-only).

## Specs

- **S1 Verify before coding** (phase file, record under Verified): "Open-Meteo daily variables for FAO-56 ET0 and precipitation, archive vs forecast endpoints, the timezone parameter, and the free-tier limits and non-commercial terms"; "the Kc–NDVI linear form and its coefficients from a cited source (peer-reviewed, ideally for a crop and climate similar to Córdoba). Record the formula, the source and its validity range"; "the effective rain method (e.g. USDA-SCS or the FAO fixed-percentage method) with its source"; plus the cited reference value for the acceptance check ("summer-season ETc and net need fall in a plausible range for the region, compared against a cited reference value recorded under Verified"), and the season definition.
- **S2 Weather completeness**: "fill `weather_daily` for the whole backfill range (reuse the phase 03 fetcher). Mark gaps; don't fill them silently."
- **S3 Daily NDVI**: "interpolate usable observations to a daily series (linear between observations, no extrapolation beyond a configurable gap such as 20 days, after which the value is null). Unit test it."
- **S4 Kc**: "Kc = a·NDVI + b (verified coefficients), clamped to the source's valid range. Labelled "estimated Kc" everywhere."
- **S5 ETc and net need**: "ETc = Kc × ET0; effective rain by the verified method; net need = max(ETc − effective rain, 0) in mm and m³/ha (×10). Keep the signed daily balance too if `components.md` needs it."
- **S6 Water-balance endpoint**: "`GET /fields/{id}/water-balance?from=&to=`: daily and aggregated values in the shape the WaterBalanceBars spec needs." WaterBalanceBars (components.md): "8 weeks ending at the latest observation", crop need and rain per week, legend "Shortfall since Oct 23: 112 mm" (sum of max(0, need − rain) per week). MetricGrid: "Water need per day: value in `water`, e.g. "5.5" + " mm, 55 m³/ha"", "Rain, last 7 days: "3" + " mm"".
- **S7 Stress z-score**: "z = (NDMI_mean − μ) / σ, where μ and σ come from usable NDMI observations in **previous seasons** within ±7 days of the same day-of-year." copy.md: "Same week = ±7 days of day-of-year, across the previous 4 seasons. If fewer than 2 past seasons exist, skip the comparison." Phase file minimum: "≥ 4 observations across ≥ 2 seasons"; below that, the "not enough history" case. Season = July–June. Acceptance: "The z-score uses only previous seasons and ±7 days of day-of-year, which a unit test proves with a synthetic history."
- **S8 Categories**: "Map z to the status categories and headline text **exactly** as `copy.md` defines them, implemented once in the backend (the frontend `copy.ts` only renders). Record where each threshold comes from." Table: "z ≤ −1 | Drier than usual for this time of year | `dry-text`"; "−1 < z ≤ −0.5 | Slightly drier than usual | `dry-text`"; "z > −0.5 | Within the usual range | `ink`"; "< 2 past seasons | Not enough history to compare yet | `ink`". Acceptance: "Status categories match `copy.md` exactly for boundary values."
- **S9 Driest sector** (user decision 2026-12-15): 8 compass wedges around the field centroid (north … north-west); NDMI mean per sector from the grid; report the driest only if its NDMI mean is ≥ 0.03 below the field mean and it holds ≥ 10% of the clear pixels; paragraph "The {north-east} sector is driest."
- **S10 Status endpoint**: "`GET /fields/{id}/status?date=`: z-score, category, headline key, driest sector, sample size."
- **S11 Alerts** (phase file + user decision): "`PUT /fields/{id}/alerts` stored in `fields.alert_settings`"; "Alerts show in the app only"; "the daily job evaluates them and records the state". Settings: on/off + "Alert me when" Slightly drier than usual / Drier than usual. Dialog behind "Set a dryness alert"; toast "Alert set" (copy.md: ""Set a dryness alert" → "Alert set""). Minimal new copy.
- **S12 Frontend**: "Wire the frontend StatusHeadline, MetricGrid and WaterBalanceBars to the new endpoints, replacing their empty states." "Every number in the UI is labelled as an estimate per `copy.md`, and nothing claims to measure soil water." Numbers in words up to nine.
- **S13 Tests and checks**: "Tests: interpolation, Kc clamp, net need with rain > ETc, the z-score with insufficient history, category boundaries, and unit conversion (1 mm = 10 m³/ha)." "The check command passes." ETc/net need plausibility vs the S1 reference.

## Tasks

| ID | Specs | Route | Status | Evidence |
|---|---|---|---|---|
| T1 Verify | S1 | delegated: Codex (role override, research) | done ctx_5489bc3bd7ad, commit a9bc8ca | Verified section filled; parent reviewed sources |
| T2 Water balance backend | S2–S6, S13 | delegated: Codex (role override) | done ctx_ec937cb78170, commit (see L7) | RED missing import → 6 focused GREEN; make check 60 passed |
| T3 Status backend | S7–S10, S13 | delegated: Codex, parallel with T1/T2 (disjoint new modules) | done ctx_b46669db0721, commit a9bc8ca | RED 16 failed → GREEN 16 passed (incl. NDVI SHA pin); make check 44 passed |
| T4 Alerts backend | S11 | delegated: Codex, after T3 | done ctx_35bfd8f4bc5a (+ parent glue: routers, daily-job call) | RED 10 → GREEN 10; parent make check 60 passed |
| T5 Frontend | S6, S10–S12 | delegated: Codex, after T2–T4 | done ctx_7ae35b5d5642 | RED 16 failed → GREEN 30 focused, 78 web; parent make check exit 0 (78 web, 60 backend) |
| T6 Acceptance | S13, all | parent + Codex verifier (Risk items 1, 3, 4) | done | verifier + 2 fixes; parent CORS fix RED→GREEN; make check 78 web / 62 backend; screenshots |

## Log

- L1 (2026-12-15, user): "start phase 7 /orchestration"
- L2 (2026-12-15, user decisions): Sectors = "8 compass wedges (Recommended)"; Alert = "Category threshold (Recommended)". Plan approved.
- L3 (2026-12-15): T1 and T3 started in parallel (run_62bf700da4bf); T2 waits for T1's Kc/effective-rain sources.
- L4 (2026-12-15, user): "cap ram and cpu heat" → caps re-sent to workers (nice -n 15, sequential, one make check, capped PostGIS only).
- L5 (2026-12-15): T3 granted grid.py (NDMI grid shares render/cache under its own key; NDVI /grid bytes pinned by a test). T1 done: Kc = 1.2395·NDVI + 0.0583 clamp [0.219435, 1.00032] (forage maize, Mexico, proxy; peak below FAO-56 maize mid 1.2, documented gap), Pe = 0.80·P, reference Rivetti 2006 Río Cuarto ETc 559–587 mm. T2 started.
- L6 (2026-12-15): T3 done: z classified before 4-dp rounding, sample SD, headline_key = category, NDMI grid cached as ndmi-c1-v1; T1+T3 committed together. Risk item 3 (shared grid.py) queued for the T6 verifier.
- L7 (2026-12-15): T2 done and committed (router include lands with T4's main.py). Pivot weather complete (0 missing days, 0 Open-Meteo calls). Nov–Mar estimated ETc / net need mm: 2023–24 425.02/318.64, 2024–25 615.00/472.16, 2025–26 549.94/403.43 vs Rivetti 559–587 mm ETc (crop cycle, different window): plausible magnitude.
- L8 (2026-12-15): T4 done; parent wired water/alerts routers and alerts.evaluate_all in the daily job; make check green (60). Risk items 1 (alert_settings shape) and 4 (concurrent settings writes vs daily job) added to the T6 verifier.
- L9 (2026-12-15, user): "the estimate labels and alert copy are fine" → approved: "Water need per day, estimated", "Crop need, estimated", alert dialog ("Set a dryness alert", "Alert me when", "Slightly drier than usual", "Drier than usual", "Off", "Set alert", "Cancel", toast "Alert set") and "Dryness alert: {headline}".
- L10 (2026-12-15): T5 done. Chart viewBox 476×130 (44 units for the approved mm axis). New strings pending user: "Couldn't set the alert. Try again.", tooltip "Not available yet". T6 started.
- L11 (2026-12-15, user): "both new strings are fine" → approved "Couldn't set the alert. Try again." and tooltip "Not available yet".
- L12 (2026-12-15): Verifier ctx_0d200e4405e0: S1–S10, S13, risk 1 and risk 3 PASS (NDVI grid identical bytes/ETag vs 5e0328f); risk 4/S11 FAIL (PUT persists stale state over a newer daily evaluation) → fix ctx_524676db6f15; S12 FAIL (rain and shortfall lack estimate labels).
- L13 (2026-12-15, user): "Add 'estimated' (Recommended)" → "Rain, last 7 days, estimated", "Estimated shortfall since {Mon d}: {n} mm".
- L14 (2026-12-15): Fixes landed: copy 336ac6e (ctx_b92a85743db4, RED 2 failed → GREEN 29); alert race (ctx_524676db6f15, RED obs 2026-12-01 vs 2026-12-04 → GREEN, make check 78 web / 61 backend). PUT now 409 after 3 conflicting attempts. Next: live check and screenshots.
- L15 (2026-12-15): Live check found PUT missing from CORS allow_methods (browser preflight 400); parent added test_put_allowed_by_cors (RED → GREEN) and the one-word fix. Screenshots in docs/progress/phase-07/. Open: React hydration mismatch on dev-only /_states. Phase 07 closed.
