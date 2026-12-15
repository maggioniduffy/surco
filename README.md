# Surco

Surco is a crop water stress monitor for fields around Córdoba, Argentina.
The web app serves a placeholder. The FastAPI service stores fields, satellite observations, NDVI grids and daily weather in PostGIS.

## Local setup

Use Node 24.15.0, pnpm 11.7.0, Python 3.12, uv, GNU Make and Docker
with Compose v2. Run commands from the repository root.

1. Run `make setup` to copy the template if needed and link the ignored root
   `.env` into the web and Compose directories.
2. Set a local password in both `POSTGRES_PASSWORD` and `DATABASE_URL`
   before the first database start. Use a URL-safe value. Keep the port in
   the URL in sync with `POSTGRES_PORT`. Only `NEXT_PUBLIC_*` values are
   intended for the browser.
3. Start the database and apply migrations.

```sh
nice -n 15 docker compose -f infra/docker/docker-compose.yml up -d --wait
make migrate
```

The runner applies numbered files from `infra/db` in lexical order and
records each filename in `schema_migrations` in the same transaction.
Add a new migration for each change to an existing database.

Run `make api` and `nice -n 15 pnpm --filter web dev` in separate terminals
after installing dependencies with `make check`. Visit
[the placeholder](http://127.0.0.1:3000) and
[the health check](http://127.0.0.1:8000/health).
Stop both with Ctrl+C, then run
`docker compose -f infra/docker/docker-compose.yml down` to keep the database volume.

## Local checks and resource limits

`make check` requires the local Compose database and root `.env`. The tests create and reset a separate `surco_test` database and use small recorded satellite fixtures. It installs locked dependencies
and runs Biome, TypeScript, the Next.js build, Ruff lint and format checks,
strict mypy and pytest sequentially at nice level 15. Run `pnpm format`
to format the web app.

- PostGIS uses at most 768 MiB and one CPU, with 96 MB shared buffers and
  4 MB work memory per operation.
- pnpm uses one child at a time. Make limits uv to one concurrent build
  and two concurrent installs.
- The Next.js build uses one worker, one Rayon thread and a 1536 MiB Node
  old-space limit. Uvicorn uses one worker. GDAL's cache is set to 128 MB.

## Backend

Run `make api` from the repository root. Open [Swagger UI](http://127.0.0.1:8000/docs)
to try the routes under `/api/v1`. Both `/health` and `/api/v1/health` check Postgres.
The server and CLI read `.env` from the working directory. Set `CORS_ORIGINS` to a
JSON array of browser origins. `FIELD_CAP` defaults to 50 and `BBOX` defaults to
`[-66,-35,-62,-29]` in west, south, east, north order.

`POST /api/v1/fields` accepts a name and a single-ring WGS84 Polygon in `geom`.
For example, the dryland reference field uses this body.

```json
{"name":"Dryland","geom":{"type":"Polygon","coordinates":[[[-63.9298688,-31.0892068],[-63.9298029,-31.0824403],[-63.9392372,-31.0823720],[-63.9393038,-31.0891384],[-63.9298688,-31.0892068]]]}}
```

Poll `GET /api/v1/fields/{id}` for `backfill_status`. A full backfill reads one
scene at a time and may take hours. Retry with `POST /api/v1/fields/{id}/backfill`.
The range includes this July–June season plus `PREVIOUS_SEASONS` complete seasons
(default 3, minimum 2). Observations and weather accept inclusive `from` and `to`
dates. Request `/api/v1/fields/{id}/grid?date=YYYY-MM-DD` for usable observations.
The API limits each IP to 10 POSTs and 60 grid reads per minute.

Run the incremental update once a day from the root with
`nice -n 15 uv run --project services/worker --locked surco-worker daily`.
It checks the previous five days of observations for late scenes, refreshes
recent weather and warms usable grids. Data sources include [Earth Search
Sentinel-2 Collection 1](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a)
and [Open-Meteo](https://open-meteo.com/) under its non-commercial free tier.
