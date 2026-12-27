import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

import httpx
import psycopg

from . import alerts
from .db import (
    Farm,
    FieldDeleted,
    Pool,
    Settings,
    Weather,
    fields,
    observations,
    pool_for,
    save,
    save_weather,
    weather_rows,
)
from .pipeline.network import ProviderError, retry
from .pipeline.read import observe
from .pipeline.search import search
from .water import complete_weather

VARIABLES = (
    "et0_fao_evapotranspiration",
    "precipitation_sum",
    "temperature_2m_min",
    "temperature_2m_max",
)
ZONE = "America/Argentina/Cordoba"
# Advisory lock held by the one backfill job that works through the queue.
QUEUE_LOCK = 7_308_325


def weather(
    pool: Pool,
    farm: Farm,
    start: date,
    end: date,
    source: Literal["archive", "forecast"],
) -> None:
    if start > end:
        return
    centre = farm.polygon.centroid
    host = "archive-api" if source == "archive" else "api"
    response = retry(
        f"Open-Meteo {source}",
        lambda: httpx.get(
            f"https://{host}.open-meteo.com/v1/{source}",
            params={
                "latitude": centre.y,
                "longitude": centre.x,
                "start_date": str(start),
                "end_date": str(end),
                "timezone": ZONE,
                "daily": ",".join(VARIABLES),
            },
            timeout=httpx.Timeout(60, connect=10),
        ).raise_for_status(),
    )
    daily = response.json()["daily"]
    rows = [
        Weather(
            day=date.fromisoformat(day),
            et0_mm=et,
            precip_mm=rain,
            tmin_c=lo,
            tmax_c=hi,
            source=source,
        )
        for day, et, rain, lo, hi in zip(
            daily["time"], *(daily[k] for k in VARIABLES), strict=True
        )
        if et is not None and rain is not None
    ]
    save_weather(pool, farm.id, rows)


def refresh_weather(
    pool: Pool, farm: Farm, start: date, today: date, daily: bool
) -> list[date]:
    """Return dates still missing after the forecast and archive overlap."""
    recent = today - timedelta(days=10)
    first = max(start, recent) if daily else start
    weather(pool, farm, recent, today, "forecast")
    weather(pool, farm, first, today - timedelta(days=1), "archive")
    present = complete_weather(weather_rows(pool, farm.id, first, today))
    expected = (first + timedelta(days=i) for i in range((today - first).days + 1))
    return [day for day in expected if day not in present]


def update(
    pool: Pool,
    raster: ThreadPoolExecutor,
    cfg: Settings,
    farm: Farm,
    daily: bool = False,
) -> bool | None:
    """Return whether the update succeeded, or None if another job has the field."""
    # The dedicated connection releases its lock on exit, even after a crash.
    # No pool connection or transaction is held across remote raster reads.
    with psycopg.connect(cfg.database_url, autocommit=True) as lock:
        acquired = lock.execute(
            "SELECT pg_try_advisory_lock(hashtextextended(%s,0))", (str(farm.id),)
        ).fetchone()
        if not acquired or not acquired[0]:
            return None
        if not lock.execute(
            """UPDATE fields SET backfill_status='running',
            backfill_error=NULL,updated_at=now() WHERE id=%s""",
            (farm.id,),
        ).rowcount:
            return True
        return process(pool, raster, cfg, farm, daily)


def process(
    pool: Pool, raster: ThreadPoolExecutor, cfg: Settings, farm: Farm, daily: bool
) -> bool:
    from .grid import cached

    error = None
    try:
        today = datetime.now(ZoneInfo(ZONE)).date()
        start = date(today.year - int(today.month < 7) - cfg.previous_seasons, 7, 1)
        missing = refresh_weather(pool, farm, start, today, daily)
        if missing:
            print(
                json.dumps(
                    {"field": str(farm.id), "weather_missing_days": len(missing)}
                ),
                flush=True,
            )
        previous = observations(pool, farm.id) if daily else []
        if previous:
            start = max(start, previous[-1].obs_date - timedelta(days=5))
        polygon = farm.polygon
        seen = {
            (scene, row.processing_baseline)
            for row in observations(pool, farm.id, start)
            for scene in row.scene_ids
        }
        if not seen and not fields(pool, farm.id):
            return True
        for item in search(polygon.bounds, f"{start}/{today}"):
            if (item.id, item.properties["s2:processing_baseline"]) in seen:
                continue
            row = raster.submit(observe, item, [polygon]).result()[0]
            save(pool, farm.id, row)
        if daily:
            for row in observations(pool, farm.id, start):
                if row.usable:
                    cached(pool, raster, farm, row, stop_on_delete=True)
    except FieldDeleted:
        return True
    except Exception as exc:  # noqa: BLE001 - isolate each field and persist failures.
        error = (
            str(exc)
            if isinstance(exc, ProviderError)
            else f"{type(exc).__name__} during update"
        )
        print(
            json.dumps({"field": str(farm.id), "error": error}),
            flush=True,
        )
    with pool.connection() as db:
        db.execute(
            "UPDATE fields SET backfill_status=%s,backfill_error=%s,updated_at=now() WHERE id=%s",
            ("failed" if error else "done", error, farm.id),
        )
    return error is None


def drain(pool: Pool, raster: ThreadPoolExecutor, cfg: Settings) -> None:
    """Backfill queued fields one at a time, oldest first."""
    held: set[UUID] = set()
    while farm := next(
        (
            f
            for f in fields(pool)
            # The queue lock means a running field was left by a stopped job.
            if f.backfill_status in ("pending", "running") and f.id not in held
        ),
        None,
    ):
        if update(pool, raster, cfg, farm) is None:
            held.add(farm.id)


def backfill(pool: Pool, raster: ThreadPoolExecutor, cfg: Settings) -> None:
    """Work through the queue unless another job already does."""
    with psycopg.connect(cfg.database_url, autocommit=True) as lock:
        while True:
            row = lock.execute(
                "SELECT pg_try_advisory_lock(%s)", (QUEUE_LOCK,)
            ).fetchone()
            if not row or not row[0]:
                return
            drain(pool, raster, cfg)
            lock.execute("SELECT pg_advisory_unlock(%s)", (QUEUE_LOCK,))
            # A job started before the unlock has exited, so check for its field.
            if not any(f.backfill_status == "pending" for f in fields(pool)):
                return


def daily(pool: Pool, raster: ThreadPoolExecutor, cfg: Settings) -> bool:
    # Only a finished field is safe to update incrementally. Others may have gaps.
    results = [
        update(pool, raster, cfg, f, f.backfill_status == "done") is not False
        for f in fields(pool)
    ]
    results.append(alerts.evaluate_all(pool))
    if not all(results):
        return False
    with pool.connection() as db:
        db.execute(
            """INSERT INTO job_runs VALUES ('daily',now())
            ON CONFLICT(name) DO UPDATE SET succeeded_at=excluded.succeeded_at"""
        )
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Update Surco fields")
    parser.add_argument("command", choices=["daily", "backfill"])
    command = parser.parse_args().command
    cfg = Settings()
    with pool_for(cfg) as pool, ThreadPoolExecutor(max_workers=1) as raster:
        if command == "backfill":
            # Failures are stored on the field, where the user can retry them.
            backfill(pool, raster, cfg)
        elif not daily(pool, raster, cfg):
            raise SystemExit(1)
