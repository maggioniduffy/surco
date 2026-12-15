# Surco

Surco is a crop water stress monitor for fields around Córdoba, Argentina.
This skeleton serves a placeholder page and an API health check.

## Local setup

Use Node 24.15.0, pnpm 11.7.0, Python 3.12, uv, GNU Make and Docker
with Compose v2. Run commands from the repository root.

1. Run `make setup` to copy the template if needed and link the ignored root
   `.env` into the web and Compose directories.
2. Set a local password in both `POSTGRES_PASSWORD` and `DATABASE_URL`
   before the first database start. Use a URL-safe value. Keep the port in
   the URL in sync with `POSTGRES_PORT`. Only `NEXT_PUBLIC_*` values are
   intended for the browser. External API placeholders are unused.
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

`make check` works without Docker or an env file. It installs locked dependencies
and runs Biome, TypeScript, the Next.js build, Ruff lint and format checks,
strict mypy and pytest sequentially at nice level 15. Run `pnpm format`
to format the web app.

- PostGIS uses at most 768 MiB and one CPU, with 96 MB shared buffers and
  4 MB work memory per operation.
- pnpm uses one child at a time. Make limits uv to one concurrent build
  and two concurrent installs.
- The Next.js build uses one worker, one Rayon thread and a 1536 MiB Node
  old-space limit. Uvicorn uses one worker. GDAL's cache is set to 128 MB.
