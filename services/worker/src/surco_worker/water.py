"""Water demand estimates in mm unless otherwise indicated."""

from collections.abc import Iterable
from datetime import date, timedelta
from itertools import pairwise

from pydantic import BaseModel

from .db import Weather
from .pipeline.stats import Observation

# docs/plan/07-water-balance.md, Verified: Reyes González et al. (2019),
# 2012 satellite fit over NDVI 0.13–0.76, and FAO fixed-percentage rain.
KC_SLOPE = 1.2395
KC_INTERCEPT = 0.0583
KC_MIN = 0.219435
KC_MAX = 1.00032
RAIN_FRACTION = 0.80


class Daily(BaseModel):
    date: date
    ndvi: float | None
    estimated_kc: float | None
    et0: float | None
    etc: float | None
    precipitation: float | None
    effective_rain: float | None
    net_need_mm: float | None
    net_need_m3_ha: float | None
    balance_mm: float | None
    weather_missing: bool


class Week(BaseModel):
    start: date
    end: date
    crop_need_mm: float | None
    rain_mm: float | None
    effective_rain_mm: float | None
    shortfall_mm: float | None


def interpolate(rows: Iterable[Observation], max_gap: int = 20) -> dict[date, float]:
    """Absent dates have no estimate, including outside the observed interval."""
    points = {
        row.obs_date: row.ndvi_mean
        for row in rows
        if row.usable and row.ndvi_mean is not None
    }
    for (start, left), (end, right) in pairwise(sorted(points.items())):
        gap = (end - start).days
        if gap <= max_gap:
            for offset in range(1, gap):
                points[start + timedelta(days=offset)] = (
                    left + (right - left) * offset / gap
                )
    return points


def estimated_kc(ndvi: float) -> float:
    return min(KC_MAX, max(KC_MIN, KC_SLOPE * ndvi + KC_INTERCEPT))


def complete_weather(rows: Iterable[Weather]) -> dict[date, Weather]:
    return {
        row.day: row
        for row in rows
        if row.et0_mm is not None and row.precip_mm is not None
    }


def daily(day: date, ndvi: float | None, weather: Weather | None) -> Daily:
    kc = estimated_kc(ndvi) if ndvi is not None else None
    et0 = weather.et0_mm if weather else None
    rain = weather.precip_mm if weather else None
    etc = kc * et0 if kc is not None and et0 is not None else None
    effective = rain * RAIN_FRACTION if rain is not None else None
    balance = effective - etc if effective is not None and etc is not None else None
    need = max(0.0, -balance) if balance is not None else None
    return Daily(
        date=day,
        ndvi=ndvi,
        estimated_kc=kc,
        et0=et0,
        etc=etc,
        precipitation=rain,
        effective_rain=effective,
        net_need_mm=need,
        net_need_m3_ha=10 * need if need is not None else None,
        balance_mm=balance,
        weather_missing=et0 is None or rain is None,
    )


def complete_sum(values: Iterable[float | None]) -> float | None:
    """Do not turn an incomplete period into a lower total."""
    total = 0.0
    for value in values:
        if value is None:
            return None
        total += value
    return total


def weekly(days: list[Daily]) -> list[Week]:
    """Align weeks to the last day, keeping any partial week at the start."""
    weeks = []
    for stop in range(len(days), 0, -7):
        group = days[max(0, stop - 7) : stop]
        crop = complete_sum(day.etc for day in group)
        effective = complete_sum(day.effective_rain for day in group)
        weeks.append(
            Week(
                start=group[0].date,
                end=group[-1].date,
                crop_need_mm=crop,
                rain_mm=complete_sum(day.precipitation for day in group),
                effective_rain_mm=effective,
                shortfall_mm=max(0.0, crop - effective)
                if crop is not None and effective is not None
                else None,
            )
        )
    return weeks[::-1]
