from datetime import date, datetime, timedelta
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel

from . import db, water
from .jobs import ZONE

router = APIRouter()


class WaterBalance(BaseModel):
    daily: list[water.Daily]
    weekly: list[water.Week]
    weather_missing_days: int
    shortfall_since: date
    total_shortfall_mm: float | None
    estimated_need_date: date | None
    estimated_need_mm: float | None
    estimated_need_m3_ha: float | None
    rain_last_7_days_mm: float | None


@router.get("/{uid}/water-balance")
def water_balance(
    uid: UUID,
    request: Request,
    start: Annotated[date | None, Query(alias="from")] = None,
    to: date | None = None,
) -> WaterBalance:
    """Estimate demand through the latest usable observation or the requested end date."""
    pool = request.app.state.pool
    if not db.fields(pool, uid):
        raise HTTPException(404, "Field not found")
    ndvi = water.interpolate(db.observations(pool, uid))
    end = to or max(ndvi, default=datetime.now(ZoneInfo(ZONE)).date())
    if start is None:
        start = date.fromordinal(max(1, end.toordinal() - 55))
    if start > end:
        raise HTTPException(422, "The start date must be on or before the end date.")
    # Bound daily allocations to the configured number of backfill seasons.
    max_days = 366 * (request.app.state.cfg.previous_seasons + 1)
    if (end - start).days >= max_days:
        raise HTTPException(422, f"Request at most {max_days} days at a time.")
    rain_start = date.fromordinal(max(1, end.toordinal() - 6))
    weather = water.complete_weather(
        db.weather_rows(pool, uid, min(start, rain_start), end)
    )
    dates = (start + timedelta(days=i) for i in range((end - start).days + 1))
    days = [water.daily(day, ndvi.get(day), weather.get(day)) for day in dates]
    weeks = water.weekly(days)
    latest = next((day for day in reversed(days) if day.net_need_mm is not None), None)
    rain = [row.precip_mm for day, row in weather.items() if day >= rain_start]
    return WaterBalance(
        daily=days,
        weekly=weeks,
        weather_missing_days=sum(day.weather_missing for day in days),
        shortfall_since=start,
        total_shortfall_mm=water.complete_sum(week.shortfall_mm for week in weeks),
        estimated_need_date=latest.date if latest else None,
        estimated_need_mm=latest.net_need_mm if latest else None,
        estimated_need_m3_ha=latest.net_need_m3_ha if latest else None,
        rain_last_7_days_mm=water.complete_sum(rain) if len(rain) == 7 else None,
    )
