export UV_CONCURRENT_BUILDS := 1
export UV_CONCURRENT_INSTALLS := 2
export RAYON_NUM_THREADS := 1
export NEXT_TELEMETRY_DISABLED := 1
export NODE_OPTIONS := --max-old-space-size=1536

.PHONY: setup check migrate api

setup:
	test -f .env || (umask 077 && cp .env.example .env)
	test -e infra/docker/.env || ln -s ../../.env infra/docker/.env
	test -e apps/web/.env || ln -s ../../.env apps/web/.env

check:
	nice -n 15 pnpm install --frozen-lockfile
	nice -n 15 uv sync --project services/worker --locked
	nice -n 15 pnpm lint
	nice -n 15 pnpm typecheck
	nice -n 15 pnpm --filter web test
	nice -n 15 pnpm --filter web build
	cd services/worker && nice -n 15 uv run --no-sync ruff check
	cd services/worker && nice -n 15 uv run --no-sync ruff format --check
	cd services/worker && nice -n 15 uv run --no-sync mypy src
	cd services/worker && nice -n 15 uv run --no-sync pytest -q

migrate:
	nice -n 15 uv run --project services/worker --locked --env-file .env python -m surco_worker.migrate

api:
	nice -n 15 uv run --project services/worker --locked uvicorn surco_worker.main:app --workers 1
