# Status

**Current phase:** 08 deploy (code ready; cost review next)

## Phases

- [x] 00 overview: architecture, data model, API surface (`00-overview.md`)
- [x] 01 setup: monorepo, tooling, PostGIS, env, local checks, design tools (`01-setup.md`)
- [x] 02 pipeline v0: standalone script for one pivot field (`02-pipeline-v0.md`)
- [x] 03 backend: FastAPI, backfill, daily job, grid endpoint (`03-backend.md`)
- [x] 04 design foundation: tokens, font, primitives (`04-design-foundation.md`)
- [x] 05 frontend: field dashboard (`05-frontend.md`)
- [x] 06 grain field: NDVI grain map on MapLibre (`06-grain-field.md`)
- [x] 07 water balance: ET0, Kc, ETc, stress, alerts (`07-water-balance.md`)
- [ ] 08 deploy: $0 hosting on Cloud Run, daily job, monitoring (`08-deploy.md`)
- [ ] 09 polish: a11y, performance, visual check, README (`09-polish.md`)
- [ ] 10 accounts (post-v1): Supabase Auth sessions and accounts via the Vercel integration (file to be written when v1 ships)

When a phase is done, tick it here, set **Current phase** to the next one, and add a session log line that names the acceptance evidence.

## Decisions log

Format: `YYYY-MM-DD · decision · why · status (accepted / pending user)`

- 2026-12-15 · The plan is split into one file per phase, and design files are referenced, never copied · keeps sessions small and keeps one source of truth · accepted
- 2026-12-15 · STAC provider: Earth Search (no URL signing); confirm the collection ID and offset handling in phase 02 · simpler auth · accepted
- 2026-12-15 · Raster reads: plain rasterio windowed reads; adopt odc-stac only if multi-date stacking needs it · fewer deps · accepted
- 2026-12-15 · Frontend host: Vercel Hobby (non-commercial) · user choice · accepted
- 2026-12-15 · No accounts in v1 (public demo + field cap). Later: sessions and accounts with Supabase Auth via the Vercel integration, as a post-v1 phase · keep v1 small; keep the data model ready for a future `owner_id` · accepted
- 2026-12-15 · Dryness alerts in-app only for now · no email cost · accepted
- 2026-12-15 · Backend host: Oracle Cloud + k3s may not be needed; evaluate $0 alternatives in phase 08 before committing · user remark · superseded 2026-12-27
- 2026-12-27 · Backend host: Google Cloud Run (API service, backfill and daily jobs, Cloud Scheduler) instead of Oracle + k3s; needs a payment method and bills past the free tier, with a spend cap to limit it · backfills take about 40 min and outlive a web request, and nothing needs a permanent VM; comparison in 08-deploy.md Verified · accepted (user); accounts and resources still wait for the phase 08 cost review
- 2026-12-27 · Backfills on Cloud Run go through one queue: a single job drains it field by field, as the local queue does · bounds database connections and cost, needs no job overrides; a second new field waits for the first (about 40 min) · accepted (implementation)
- 2026-12-15 · Resource caps on the dev machine (12 cores, 7 GB RAM): capped containers, single-process servers, sequential checks, low build parallelism · user asked to cap RAM and CPU heat · accepted
- 2026-12-15 · Progress screenshots per phase under `docs/progress/phase-NN/`, shown to the user at the end of each phase · user request · accepted
- 2026-12-15 · Design skills for UI phases (05, 06, 09): `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max`, `ui-ux-pro-max:design`, used to review and polish within `docs/design/`, never to change it · user choice · accepted
- 2026-12-15 · Implementation runs through Orca workers (Codex); the orchestrator plans, reviews diffs and integrates · user asked for /orchestration · accepted
- 2026-12-15 · Tooling: Biome for web lint/format; plain SQL migrations in `infra/db/` applied by a transactional psycopg runner (`make migrate`); `make check` is the single local check · from phase 01 · accepted
- 2026-12-15 · Next.js 16 runs with `--webpack` and `experimental.cpus: 1`; UI UX Pro Max `--stack nextjs` · resource caps, verified in 01-setup.md · accepted
- 2026-12-15 · Commit each phase when it finishes, on branch `feat/surco-v1` (push and PRs stay with the user) · user request · accepted
- 2026-12-15 · Reference field: center pivot at −63.9371783, −31.0755298 (tile 20JML, ~44 km NE of Córdoba) plus the adjacent dryland rectangle; polygons in 02-pipeline-v0.md Verified · confirmed in S2B_20JML_20251023_0_L2A · accepted
- 2026-12-15 · Phase 03 moves to Earth Search `sentinel-2-c1-l2a` only, if it covers the backfill range, instead of the legacy collection with per-item substitution (the legacy `boa_offset_applied` flag is wrong for 16 early-2025 items) · one consistent offset rule · accepted (verify coverage in 03)
- 2026-12-15 · Earth Search `sentinel-2-c1-l2a` only (563 items, 530 dates since 2023-07-01, tile 20JML); backfill = current season + 3 previous (July–June) · verified in 03 · accepted
- 2026-12-15 · Grid cache in a Postgres table `grid_cache` keyed by (field, date, pipeline version), invalidated when the winning scene changes · shared by API and CLI, no extra volume · accepted
- 2026-12-15 · /grid error codes (contract is silent): 404 missing field/acquisition, 409 unusable date, 422 bad date/polygon, 429 cap or rate limit · from 03 · accepted
- 2026-12-15 · Phase 03 CSV parity exception: on 2025-04-13 C1 has an extra S2B scene that wins the dedupe tie-break, max diff 0.0109 (NDMI p90); the other 316 dates match within 1e-6 · expected from the collection switch · accepted
- 2026-12-15 · STAC calls use (10 s, 35 s) timeouts with 3 attempts; Open-Meteo 10 s/60 s · a dead socket hung the first backfill · accepted
- 2026-12-15 · Phase 04: tokens missing from tokens.css (type scale, radii, layout spacing, on-water white, segment sizes from the reference) live in the app's own @theme; Tailwind default colours, shadows, text sizes and radii are reset · docs/design/ is read-only · accepted
- 2026-12-15 · Disabled buttons keep native behaviour with no visual change for now; revisit when a real disabled case appears (likely the alert button, phase 07) · design files are silent · superseded 2026-12-15
- 2026-12-15 · Disabled buttons get a visible state: 50% opacity through an app token `--opacity-disabled` (not in docs/design) · user asked to correct the identical enabled/disabled look · accepted
- 2026-12-15 · Web tests: Vitest + testing-library + jsdom, one worker, run in `make check` · phase 04 acceptance needs one test per primitive · accepted
- 2026-12-15 · Phase 05 fetch layer: TanStack Query (@tanstack/react-query) · polling with back-off via refetchInterval, caching · accepted (user choice)
- 2026-12-15 · Phase 05 API types: generated with openapi-typescript (dev dependency) from the FastAPI schema, thin hand-written fetch wrapper, no runtime client dependency · no `any`, no hand-kept duplicates · accepted
- 2026-12-15 · Phase 05 routing: T1 foundation (one Codex worker), then T2 header/switcher/draw/map and T3 side-column components in parallel (disjoint surfaces), then T4 integration, states page, Playwright, design review · parallel independent units after a shared base · accepted
- 2026-12-15 · Phase 05 copy: the T1 strings outside copy.md (Fields, Select field, Field name, Cancel, Field map, fields/create errors, Date, Metric) are approved; any further UI text stays minimal (accessible names and unnamed errors only, a few plain words), no helper captions or tooltips the design doesn't show · user: let the design talk · accepted
- 2026-12-15 · DateScrubber on narrow columns: plain horizontal scroll that starts at the selected date, no paging buttons · user choice, nothing the design doesn't show · accepted
- 2026-12-15 · Page title "Surco" via Next metadata (copy.ts brand string) · WCAG page title; copy.md lists no title · accepted (user)
- 2026-12-15 · From 1084px wide (columns side by side) the footer sits under the DateScrubber in the map column instead of its own row; narrow layouts keep it last · removes a needless page scroll; departs from docs/design (scrubber was last in the column) · accepted (user)
- 2026-12-15 · Desktop (>=1084px wide) fits the window height: viewport-based spacing, map flexes down to 420px, the two charts sit side by side, four metrics per row from 1360px, scrubber ticks shrink to fit (no horizontal scroll); pages scroll only on mobile, narrow or short (<~720px) windows · user: "the content should adjust automatically and only scroll on mobiel or small screens"; departs from docs/design layout · accepted (user)
- 2026-12-15 · Higher contrast via app @theme overrides: ground #F5F7F3, map #CDD8CC with a #617364 1px outline, band #AEBDAC, ticks #587369/#79897E, axis-line #718275, ink/muted/water darkened (data marks >=3:1, text >=4.5:1) · user: "contraste more the data vs the background", "map/bg contrast is hard"; departs from docs/design tokens · accepted (user)
- 2026-12-15 · Phase 06 review fixes: map panel back to #E3E8E1 with the #617364 outline (mid NDVI grain readability, dataviz check); date loading caption separate from backfill copy; attribution inset; legend space reserved in camera fit; scrubber 44px tap targets; season chart y axis (NDVI [0,1], NDMI [-0.4,0.6]) with hover tooltip and off-scale carets; water bars mm axis · user-approved departures from docs/design ("Date loading message", "Bigger phone tap targets", "Legend clear of the field", "Chart hover + off-scale mark", "Lighten map panel", "the Y axis has no names in neither graphic") · accepted (user)

- 2026-12-15 · Driest sector: 8 compass wedges around the centroid, reported only when ≥ 0.03 below the field mean NDMI with ≥ 10% of clear pixels · design files silent · accepted (user)
- 2026-12-15 · Dryness alerts: dialog with Off / Slightly drier than usual / Drier than usual stored in fields.alert_settings with an evaluated state; in-app line "Dryness alert: {headline}"; saves and the daily run compare-and-swap (409 after three conflicts) · design files silent · accepted (user)
- 2026-12-15 · Water inputs: estimated Kc = 1.2395·NDVI + 0.0583 clamped [0.219, 1.000] (forage maize proxy; peak below FAO-56 maize 1.2), effective rain 0.80·P, season July–June · verified in 07 · accepted
- 2026-12-15 · Estimate copy: "Water need per day, estimated", "Rain, last 7 days, estimated", "Crop need, estimated", "Estimated shortfall since {date}: {n} mm"; WaterBalanceBars viewBox 476×130 to fit the approved mm axis · user approved · accepted (user)

## Session log

Format: `YYYY-MM-DD · phase · what was done · next step`

- 2026-12-15 · planning · Wrote CLAUDE.md, STATUS.md, `/phase` command and phase files 00–09 · start phase 01
- 2026-12-15 · 01 setup · Codex worker ctx_bfbfe94a1b6b: PostGIS 3.5 healthy (768m/1 CPU), migration 001 applied, web placeholder and /health 200, `make check` green from a clean copy, screenshots in docs/progress/phase-01/ · commits b5cad90 (plan), 9930748 (setup; worker scaffold lands with phase 02) · start phase 02
- 2026-12-15 · 02 pipeline v0 · Codex worker ctx_77769bb7d60e: 350 items → 317 unique dates (pivot 166 usable / 151 cloudy), irrigated pivot double-crops while the dryland has one summer crop (strongest contrast Aug–Nov), no step across the 2022 baseline, 8 unit tests RED→GREEN, `make check` green · start phase 03
- 2026-12-15 · 03 backend · Codex worker ctx_fb173bfeefd7: pivot via POST /fields → done, 530 observations (271 usable) and 1,264 weather rows, unchanged after two daily runs; /grid 8.95 s cold vs 0.012 s cached; 27 tests and `make check` green; first backfill hung on a dead STAC socket, fixed with timeouts and retries · phase 04 on hold per user
- 2026-12-15 · 04 design foundation · Codex worker ctx_7d7bb789803c (+ follow-up ctx_178406fd12b9 for the 4px segment gap): tokens.css imported directly, app @theme extensions, Instrument Sans via next/font, PillButton and SegmentedControl with 2 tests RED→GREEN, /_primitives 200 dev / 404 prod, 11/11 contrast pairs pass AA (min 4.56:1), no raw hex/px outside @theme, `make check` green, screenshots in docs/progress/phase-04/ · start phase 05
- 2026-12-15 · 05 frontend · Codex workers T1 ctx_556596b50e9d (foundation), T2 ctx_fd7ef91c2751 and T3 ctx_d5c2446f9565 in parallel (map side / side column), T4 ctx_bfd33eb82fee plus follow-ups (fixes, /_states, Playwright, native scrubber scroll, disabled opacity, page title, background polling): `make check` green (56→57 web, 27 backend tests), e2e happy path passed in 1.2 h after a fix, design review found no departures, screenshots in docs/progress/phase-05/; open: backfill LookupError on delete mid-run (phase 03 code), user's .env basemap placeholder · start phase 06
- 2026-12-15 · 06 grain field · Codex workers: grain ctx_03c8bc840186, contrast ctx_7910591472ba, review ctx_ba9e8bb863c4 (8 design skills + live checks), fixes ctx_1fd8fc6022f7 (map) and ctx_777b2dfbe52b/ctx_8b592cfd4e96/ctx_bf44cfa3ba0f (scrubber, chart axes, strict types); parent ran dataviz. Live: 0 idle redraws, 1 per change, prefetch 14.9 s ahead, no-WebGL fallback OK. `make check` green (75 web, 28 backend). Screenshots in docs/progress/phase-06/ · start phase 07
- 2026-12-15 · 07 water balance · Codex workers: verify ctx_5489bc3bd7ad, water ctx_ec937cb78170, status ctx_b46669db0721, alerts ctx_35bfd8f4bc5a, web ctx_7ae35b5d5642, verifier ctx_0d200e4405e0, fixes ctx_524676db6f15 (alert race) and ctx_b92a85743db4 (estimate labels); parent fixed CORS PUT found in the live check. Pivot Nov–Mar ETc 425–615 mm vs Rivetti 559–587 mm; `make check` green (78 web, 62 backend); screenshots in docs/progress/phase-07/; open: hydration warning on the dev-only /_states page · start phase 08
- 2026-12-27 · 08 deploy · Compared six free hosts against official limits, measured the worker (192 MB peak, about 4 s per scene), user chose Cloud Run; rewrote 08-deploy.md and updated 00-overview.md · cost review for user approval, then the code tasks
- 2026-12-27 · 08 deploy · Code for Cloud Run: backfill job, job start from the API, safe daily pass, forwarded client address, `$PORT`, `last_daily_run`; fixed the image missing libexpat; 80 backend and 78 web tests green, image smoke-tested · cost review for user approval
