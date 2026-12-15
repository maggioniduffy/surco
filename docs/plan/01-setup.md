# Phase 01: Setup

## Goal

Set up a working monorepo skeleton: web app, Python worker and infra folders. It includes PostGIS in Docker, lint and format tooling, env templates, and one local command that runs every check. No product features yet. The design review tools are installed and checked.

## Read first

- `docs/plan/00-overview.md` (Stack, Data model)
- `docs/plan/STATUS.md`

## Tasks

- [x] Git is already initialized (remote `origin` exists). Add `.gitignore` (node_modules, .next, .venv, `.env`, data/, *.tif, caches), `.editorconfig`.
- [x] Monorepo layout:
  ```
  apps/web/            Next.js app (App Router, TS strict, Tailwind v4)
  services/worker/     FastAPI + pipeline (uv project, src layout: src/surco_worker/)
  infra/docker/        docker-compose.yml, Dockerfile.worker
  infra/k8s/           manifests (filled in phase 08)
  infra/db/            SQL migrations
  docs/plan/, docs/design/
  ```
- [x] pnpm workspace (`pnpm-workspace.yaml`) with `apps/web`. Pin the Node version (`.nvmrc` or `engines`) and the pnpm version (`packageManager`).
- [x] Scaffold `apps/web`: Next.js App Router, TypeScript `strict: true` plus `noUncheckedIndexedAccess`, Tailwind v4, Zustand. Keep only the placeholder page; no design work (phase 04 does that).
- [x] Web lint and format: ESLint (Next config) + Prettier, or Biome. Pick one, record it in the decisions log, and add `pnpm lint`, `pnpm typecheck` and `pnpm format`.
- [x] Scaffold `services/worker` with uv: Python 3.12 pinned (`.python-version`), deps `fastapi`, `uvicorn`, `pystac-client`, `rasterio`, `shapely`, `pyproj`, `numpy`, `psycopg[binary]` (or asyncpg), `httpx`, `pydantic-settings`; dev deps `ruff`, `mypy` (or pyright), `pytest`.
- [x] ruff config (lint + format, with import sorting), strict type checking on `src/`, and a `pytest` smoke test.
- [x] `infra/docker/docker-compose.yml`: `postgis/postgis` image with a pinned tag, named volume, healthcheck, and a port taken from env.
- [x] Migration tooling: plain SQL files plus a tiny runner, or a migration tool. Record the choice. The first migration enables `postgis` and `pgcrypto` and creates the three tables from `00-overview.md`, with their unique keys.
- [x] `.env.example` at the root (and per app if needed): `DATABASE_URL`, `STAC_API_URL`, `STAC_COLLECTION`, `OPEN_METEO_BASE_URL`, `CORS_ORIGINS`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_BASEMAP_STYLE_URL`. Placeholder values only.
- [x] One local check command (`make check`, `just check` or `scripts/check.sh`) that runs web lint, typecheck and build, worker ruff, ruff format check, type check and pytest. GitHub Actions minutes are used up, so there is **no CI**. Optionally add a git pre-commit hook that runs the fast subset.
- [x] Design review tools:
  - [x] `npm install -g ui-ux-pro-max-cli@2.15.0`
  - [x] `uipro init --ai claude` in the repo root
  - [x] `python3 .claude/skills/ui-ux-pro-max/scripts/search.py --help`, then record the correct `--stack` value for Next.js/Tailwind under Verified
  - [x] `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "accessible" --stack <stack>` returns results
  - [x] Check whether the frontend-design skill is available and record it under Verified
- [x] Resource caps (dev machine: 12 cores, 7 GB RAM): PostGIS with `mem_limit` ≤ 768m, `cpus` ≤ 1.0 and conservative `shared_buffers`/`work_mem`; uvicorn with one worker; `GDAL_CACHEMAX` capped in `.env.example`; `.npmrc` `child-concurrency` low; uv concurrency capped (`UV_CONCURRENT_BUILDS=1`, `UV_CONCURRENT_INSTALLS=2`); `NODE_OPTIONS=--max-old-space-size` for builds; Next.js build worker count limited (verify the config key); the check command runs steps sequentially under `nice`. Document the caps in the README.
- [x] Progress screenshots in `docs/progress/phase-01/`: the placeholder page and `/health` JSON, taken with a headless browser that is already installed (don't download browsers).
- [x] Root `README.md` stub: what the project is, prerequisites, and `docker compose up` + dev commands.

## Acceptance criteria

- `docker compose -f infra/docker/docker-compose.yml up -d` starts PostGIS and the healthcheck passes. `SELECT postgis_version();` works.
- Migrations apply cleanly to an empty DB and create `fields`, `observations` and `weather_daily` with the documented types and unique keys.
- `pnpm --filter web dev` serves the placeholder page; `uv run uvicorn ...` serves `GET /health` → 200.
- The single check command passes from a clean clone.
- `.env` is git-ignored and `.env.example` is committed. No secret appears in git.
- The UI UX Pro Max search command returns results, and the stack value is recorded under Verified.

## Out of scope

Pipeline logic, API endpoints beyond `/health`, any design work, deployment and k8s manifests.

## Gotchas

- `rasterio` wheels bundle GDAL. Don't also install system GDAL unless a wheel is missing for your platform.
- Pin the PostGIS image tag. `latest` breaks volumes on major upgrades.
- Tailwind v4 is configured in CSS (`@import "tailwindcss"`, `@theme`), not in `tailwind.config.js`. Phase 04 relies on this.
- `uipro init` writes into `.claude/`. Check that it doesn't overwrite `.claude/commands/phase.md`.
- `npm install -g` modifies the global environment. It's free, but note it in the session log.

## Verified

- 2026-12-15 · Local version checks (`node -v`, `pnpm -v`, `uv --version`, `uv sync`, `pnpm --filter web list --depth=0`) showed Node 24.15.0, pnpm 11.7.0, uv 0.11.28, Python 3.12.13, FastAPI 0.168.1, Ruff 0.17.7, mypy 2.4.1, pytest 9.2.0, Next.js 16.5.1, TypeScript 5.9.3, Zustand 5.1.0 and Biome 2.6.11.
- 2026-12-15 · Installed Next.js docs at `apps/web/node_modules/next/dist/docs/app/getting-started/css.md` describe the webpack setup used here. Tailwind 4.3.5 uses `@tailwindcss/postcss` in `postcss.config.mjs` and `@import "tailwindcss";` in global CSS. Both dev and build use `--webpack`.
- 2026-12-15 · Next.js 16.5.1 documents `experimental.cpus` in the installed `dist/server/config-shared.d.ts` types. The worker selection in `dist/build/index.js` reads that value and `next build --webpack` reported “Collecting page data using 1 worker”. The same types list `agentRules` and `experimental.agentUpgrade`, disabled to prevent generated instructions in the app.
- 2026-12-15 · Installed UI UX Pro Max CLI 2.15.0 globally and ran `uipro init --ai claude`. The existing phase command matched its backup. `python3 .claude/skills/ui-ux-pro-max/scripts/search.py --help` lists `nextjs` for Next.js and `html-tailwind` for plain HTML. Searching `"accessible" --stack nextjs` returned one result from `stacks/nextjs.csv`.
- 2026-12-15 · The Claude frontend-design plugin is installed locally at `~/.claude/plugins/cache/claude-plugins-official/frontend-design/1.1.1/skills/frontend-design/SKILL.md`. It was not invoked for the placeholder.
- 2026-12-15 · Docker Compose 2.29.1 started `postgis/postgis:17-3.5` and Docker reported healthy. `SELECT postgis_version();` returned `3.5 USE_GEOS=1 USE_PROJ=1 USE_STATS=1`. `make migrate` applied `001_initial.sql` once on a new volume. PostgreSQL catalogs confirmed column types, the GiST index and both date keys. A repeat run skipped the applied file.
- 2026-12-15 · Local HTTP requests returned 200 for the placeholder and `{"status":"ok"}` from `/health`. Installed Google Chrome 157.0.8103.78 captured [the placeholder](../progress/phase-01/placeholder.png) and [the health response](../progress/phase-01/health.png).
- 2026-12-15 · `make check` exited 0 in a clean source copy without dependencies or env files. The build generated 3/3 static pages using one worker. Ruff reported “All checks passed!” and “4 files already formatted”, mypy reported “Success: no issues found in 3 source files” and pytest reported “1 passed in 0.64s”.
- 2026-12-15 · `git check-ignore .env apps/web/.env infra/docker/.env` returned all three paths. The local password had zero matches in unignored new files. `git status --short .env.example` returned `?? .env.example`. Committing the placeholder template is deferred to integration.
