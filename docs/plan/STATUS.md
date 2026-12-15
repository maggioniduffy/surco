# Status

**Current phase:** 01 setup (00 overview is reference material with no build tasks)

## Phases

- [x] 00 overview: architecture, data model, API surface (`00-overview.md`)
- [ ] 01 setup: monorepo, tooling, PostGIS, env, local checks, design tools (`01-setup.md`)
- [ ] 02 pipeline v0: standalone script for one pivot field (`02-pipeline-v0.md`)
- [ ] 03 backend: FastAPI, backfill, daily job, grid endpoint (`03-backend.md`)
- [ ] 04 design foundation: tokens, font, primitives (`04-design-foundation.md`)
- [ ] 05 frontend: field dashboard (`05-frontend.md`)
- [ ] 06 grain field: NDVI grain map on MapLibre (`06-grain-field.md`)
- [ ] 07 water balance: ET0, Kc, ETc, stress, alerts (`07-water-balance.md`)
- [ ] 08 deploy: $0 hosting, CronJob, monitoring (`08-deploy.md`)
- [ ] 09 polish: a11y, performance, visual check, README (`09-polish.md`)

When a phase is done, tick it here, set **Current phase** to the next one, and add a session log line that names the acceptance evidence.

## Decisions log

Format: `YYYY-MM-DD · decision · why · status (accepted / pending user)`

- 2026-12-15 · The plan is split into one file per phase, and design files are referenced, never copied · keeps sessions small and keeps one source of truth · accepted
- 2026-12-15 · STAC provider: Earth Search (`sentinel-2-c1-l2a`, no URL signing) is the default, with Planetary Computer as the fallback · simpler auth; confirm the collection and its offset handling in phase 02 · **pending user**
- 2026-12-15 · Raster reads: start with plain rasterio windowed reads; adopt odc-stac only if multi-date stacking needs it · fewer dependencies for single-field windows · **pending user**
- 2026-12-15 · Frontend host: Cloudflare Pages or Vercel Hobby (both non-commercial or free) · decide in phase 08 · **pending user**
- 2026-12-15 · No user accounts in v1. Fields are public demo data, with a field cap to bound worker load · keeps cost and scope down · **pending user**
- 2026-12-15 · Dryness alerts appear in the app only, with no email or push · email providers add cost or abuse risk · **pending user**

## Session log

Format: `YYYY-MM-DD · phase · what was done · next step`

- 2026-12-15 · planning · Wrote CLAUDE.md, STATUS.md, `/phase` command and phase files 00–09 · start phase 01
