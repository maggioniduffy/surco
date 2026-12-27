# Surco

Surco is a crop water stress monitor for fields around Córdoba, Argentina. The user draws a field on a map and sees how its NDVI and NDMI changed over time (Sentinel-2), an estimate of crop water demand (mm and m³/ha), and a flag when the field is drier than the same week in past seasons.
It is a portfolio piece for geo/GIS data developer roles, with a running cost target of $0.

## How to use this plan

1. Read `docs/plan/STATUS.md` to find the current phase.
2. Read ONLY that phase file and the files it lists under "Read first". Do not load other phases or design files "just in case".
3. Tick tasks in `STATUS.md` (and in the phase file) as you finish them. Add decisions to the decisions log and one line per session to the session log.
4. Don't start the next phase until every acceptance criterion of the current one is met and recorded.

The `/phase <n>` command does steps 1–2 and lists the tasks left.

## Index

| File | What it is |
|---|---|
| `docs/plan/STATUS.md` | Current phase, phase checklist, decisions log, session log |
| `docs/plan/00-overview.md` | Architecture, stack, data model, API surface, key decisions |
| `docs/plan/01-setup.md` | Monorepo, tooling, docker-compose PostGIS, env files, local checks, design tools |
| `docs/plan/02-pipeline-v0.md` | Standalone STAC → NDVI/NDMI script for one hardcoded pivot field |
| `docs/plan/03-backend.md` | FastAPI endpoints, backfill, daily job, grid endpoint, caching |
| `docs/plan/04-design-foundation.md` | Tokens into Tailwind v4, font, base styles, primitives |
| `docs/plan/05-frontend.md` | Field dashboard, all components and states |
| `docs/plan/06-grain-field.md` | NDVI grain map on MapLibre |
| `docs/plan/07-water-balance.md` | ET0, Kc, ETc, net need, stress z-score, driest sector, alerts |
| `docs/plan/08-deploy.md` | $0 hosting on Cloud Run, daily job, secrets, monitoring |
| `docs/plan/09-polish.md` | Accessibility, performance, visual check, README, demo script |
| `docs/design/HANDOFF.md` | Design handoff overview and non-negotiables |
| `docs/design/tokens.md` | Colours, NDVI ramp, type, spacing, layout rules |
| `docs/design/tokens.css` | The same tokens as CSS custom properties |
| `docs/design/components.md` | Every component: states, a11y, keyboard behaviour |
| `docs/design/copy.md` | Status headline logic and all UI strings |
| `docs/design/grain-field.md` | Grain map spec, `/grid` API contract, MapLibre wiring |
| `docs/design/grain-field.ts` | Reference grain renderer (static) |
| `docs/design/reference/Main.dc.html` | Visual spec; only for exact values not found elsewhere |

## Standing rules

- English for code, comments, commits and UI copy.
- TypeScript in strict mode. Python is linted with ruff and fully type-hinted.
- Never invent data. Before coding against an uncertain API detail, check it against the official docs or a real STAC item, then record it under "Verified" in the phase file (source URL or item ID, plus the date). This always covers: STAC asset keys, the processing baseline 04.00 reflectance offset, Open-Meteo variable names, refreshing a non-animated MapLibre canvas source, and OpenFreeMap terms.
- Every result is an estimate. The UI never claims that NDMI or Kc measure soil water.
- Secrets live only in `.env` (git-ignored). Commit `.env.example` with placeholder values.
- Flag anything that could cost money (paid tiers, egress, card-required signups, usage above free limits) and ask before doing it.
- Before any UI work, read the design files the phase lists. Follow them exactly, and ask before deviating. Never edit `docs/design/`.
- Design skills for UI phases (05, 06, 09): `taste-skill:design-taste-frontend`, `ui-ux-pro-max:ui-ux-pro-max`, `ui-ux-pro-max:design` (plus the UI UX Pro Max CLI). Use them to review and polish the build against the design; they never change `docs/design/`.
- Cap RAM and CPU on the dev machine (7 GB RAM): use the capped services in `infra/docker/docker-compose.yml`, run one server process each, run checks sequentially, keep build/install parallelism low, prefix heavy commands with `nice -n 15`, and never run two builds at once.
- At the end of each phase, save progress screenshots to `docs/progress/phase-NN/` and show them to the user.
- Ask before any change to scope, cost or the stack.

Architecture details and code belong in the phase files, not here.
