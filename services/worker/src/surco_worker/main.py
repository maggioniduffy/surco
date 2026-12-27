import asyncio
import json
from collections.abc import AsyncIterator, Awaitable, Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import date, datetime
from time import monotonic
from typing import Annotated
from uuid import UUID, uuid4

import psycopg
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from psycopg_pool import PoolTimeout
from pydantic import BaseModel

from . import cloud, db, jobs
from .alerts_api import router as alerts_router
from .grid import Grid, cached, prefetch
from .pipeline.stats import Observation
from .status_api import router as status_router
from .water_api import router as water_router


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    cfg = db.Settings()
    limits.clear()
    with (
        db.pool_for(cfg) as pool,
        ThreadPoolExecutor(max_workers=1) as raster,
        ThreadPoolExecutor(max_workers=1) as queue,
    ):
        app.state.queue = queue
        app.state.cfg = cfg
        app.state.pool = pool
        app.state.raster = raster
        yield


app = FastAPI(title="Surco", lifespan=lifespan)
BASE = "/api/v1/fields"
app.include_router(alerts_router, prefix=BASE)
app.include_router(status_router, prefix=BASE)
app.include_router(water_router, prefix=BASE)
limits: dict[tuple[str, str], tuple[float, int]] = {}


def client_address(request: Request) -> str:
    """Identify the caller for rate limiting."""
    if app.state.cfg.k_service:
        # Cloud Run's proxy is the peer. Callers can prepend entries, not append them.
        forwarded = ",".join(request.headers.getlist("x-forwarded-for"))
        if address := forwarded.rpartition(",")[2].strip():
            return address
    return request.client.host if request.client else ""


@app.middleware("http")
async def log(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    rid = str(uuid4())
    path = request.url.path
    key = (client_address(request), request.method)
    limit = 10 if request.method == "POST" else 60 if path.endswith("/grid") else 0
    now = monotonic()
    if limit:
        for k in [k for k, v in limits.items() if now - v[0] >= 60]:
            del limits[k]
        start, count = limits.get(key, (now, 0))
        limits[key] = (start, count + 1)
    if limit and count >= limit:
        response = Response(
            '{"detail":"Rate limit reached"}', 429, media_type="application/json"
        )
    else:
        response = await call_next(request)
    response.headers["X-Request-ID"] = rid
    print(
        json.dumps({"request_id": rid, "path": path, "status": response.status_code}),
        flush=True,
    )
    return response


class Health(BaseModel):
    status: str
    last_daily_run: datetime | None


@app.get("/health")
@app.get("/api/v1/health")
def health() -> Health:
    """Report the database connection and the last daily run without errors."""
    try:
        with app.state.pool.connection() as conn:
            row = conn.execute(
                "SELECT succeeded_at FROM job_runs WHERE name='daily'"
            ).fetchone()
    except (psycopg.Error, PoolTimeout) as e:
        raise HTTPException(503, "Database unavailable") from e
    return Health(status="ok", last_daily_run=row["succeeded_at"] if row else None)


@app.get(BASE)
def farms() -> list[db.Farm]:
    return db.fields(app.state.pool)


@app.get(BASE + "/{uid}")
def get(uid: UUID) -> db.Farm:
    rows = db.fields(app.state.pool, uid)
    if not rows:
        raise HTTPException(404, "Field not found")
    return rows[0]


async def run_backfill(farm: db.Farm) -> None:
    await asyncio.get_running_loop().run_in_executor(
        app.state.queue,
        jobs.update,
        app.state.pool,
        app.state.raster,
        app.state.cfg,
        farm,
    )


def request_backfill(farm: db.Farm, tasks: BackgroundTasks) -> db.Farm:
    """Hand the backfill to the Cloud Run job, or to the local queue without one."""
    job = app.state.cfg.backfill_job
    if job is None:
        tasks.add_task(run_backfill, farm)
        return farm
    db.queue_backfill(app.state.pool, farm.id)
    if not cloud.start_backfill(job):
        db.fail_backfill(app.state.pool, farm.id, "Could not start the backfill")
    return get(farm.id)


@app.post(BASE, status_code=201)
def create(data: db.NewField, tasks: BackgroundTasks) -> db.Farm:
    try:
        farm = db.create(app.state.pool, app.state.cfg, data)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    except db.CapacityError as e:
        raise HTTPException(429, "Field cap reached") from e
    return request_backfill(farm, tasks)


@app.post(BASE + "/{uid}/backfill", status_code=202)
def rerun(uid: UUID, tasks: BackgroundTasks) -> db.Farm:
    return request_backfill(get(uid), tasks)


@app.delete(BASE + "/{uid}", status_code=204)
def delete(uid: UUID) -> None:
    with app.state.pool.connection() as conn:
        if not conn.execute("DELETE FROM fields WHERE id=%s", (uid,)).rowcount:
            raise HTTPException(404, "Field not found")


@app.get(BASE + "/{uid}/observations")
def observations(
    uid: UUID,
    start: Annotated[date, Query(alias="from")] = date.min,
    to: date = date.max,
) -> list[Observation]:
    return db.observations(app.state.pool, get(uid).id, start, to)


@app.get(BASE + "/{uid}/weather")
def weather(
    uid: UUID,
    start: Annotated[date, Query(alias="from")] = date.min,
    to: date = date.max,
) -> list[db.Weather]:
    get(uid)
    return db.weather_rows(app.state.pool, uid, start, to)


@app.get(BASE + "/{uid}/grid", response_model=Grid)
def grid(
    uid: UUID,
    request: Request,
    tasks: BackgroundTasks,
    day: Annotated[date, Query(alias="date")],
) -> Response:
    farm = get(uid)
    rows = db.observations(app.state.pool, uid, day, day)
    if not rows:
        raise HTTPException(404, "Observation not found")
    if not rows[0].usable:
        raise HTTPException(409, "Observation is not usable")
    payload, etag = cached(app.state.pool, app.state.raster, farm, rows[0])
    headers = {"Cache-Control": "public, max-age=86400, immutable", "ETag": etag}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=headers)
    # Cloud Run stops the CPU after the response. The web app requests neighbours too.
    if app.state.cfg.backfill_job is None:
        tasks.add_task(prefetch, app.state.pool, app.state.raster, farm, day)
    return Response(payload, headers=headers, media_type="application/json")


app.add_middleware(
    CORSMiddleware,
    allow_origins=db.CorsSettings().cors_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "If-None-Match"],
    expose_headers=["ETag", "X-Request-ID"],
)
