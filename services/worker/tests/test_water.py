from datetime import date, timedelta
from unittest.mock import Mock, patch
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_backend import FIELD

from surco_worker import db, jobs, water, water_api
from surco_worker.main import BASE, lifespan
from surco_worker.pipeline.stats import Observation

pytest_plugins = ("test_backend",)
DAY = date(2026, 11, 1)


def observation(offset: int, value: float, usable: bool = True) -> Observation:
    return Observation(
        DAY + timedelta(days=offset), ("scene",), "05.00", 100, 1, usable, value
    )


def weather(offset: int, rain: float = 0) -> db.Weather:
    return db.Weather(
        day=DAY + timedelta(days=offset),
        et0_mm=5,
        precip_mm=rain,
        tmin_c=None,
        tmax_c=None,
        source="archive",
    )


def test_interpolation() -> None:
    rows = [
        observation(0, 0.2),
        observation(2, 0.9, False),
        observation(4, 0.6),
        observation(25, 0.7),
    ]
    series = water.interpolate(rows)
    assert series.get(DAY + timedelta(days=2)) == pytest.approx(0.4)
    for offset in (-1, 5, 24, 26):
        assert series.get(DAY + timedelta(days=offset)) is None
    assert series[DAY + timedelta(days=25)] == 0.7
    assert water.interpolate(rows, max_gap=3).get(DAY + timedelta(days=2)) is None


def test_estimated_kc() -> None:
    assert water.estimated_kc(-0.1) == pytest.approx(0.219435)
    assert water.estimated_kc(0.5) == pytest.approx(0.67805)
    assert water.estimated_kc(0.9) == pytest.approx(1.00032)


def test_daily_need_and_weekly_offset() -> None:
    days = [
        water.daily(row.day, 0.5, row)
        for row in (weather(i, 30 if i == 1 else 0) for i in range(7))
    ]
    assert days[0].net_need_mm == pytest.approx(3.39025)
    assert days[0].net_need_m3_ha == pytest.approx(33.9025)
    assert days[1].net_need_mm == 0
    assert days[1].balance_mm == pytest.approx(24 - 3.39025)
    (week,) = water.weekly(days)
    assert week.crop_need_mm == pytest.approx(7 * 3.39025)
    assert week.rain_mm == 30
    assert week.effective_rain_mm == 24
    assert week.shortfall_mm == 0


@pytest.mark.parametrize("daily", [False, True])
def test_weather_refresh(daily: bool) -> None:
    today = date(2026, 12, 15)
    recent = today - timedelta(days=10)
    start = date(2023, 7, 1)
    with (
        patch.object(jobs, "weather") as fetch,
        patch.object(jobs, "weather_rows", return_value=[]),
    ):
        pool, farm = Mock(), Mock()
        missing = jobs.refresh_weather(pool, farm, start, today, daily)
    first = recent if daily else start
    assert [call.args for call in fetch.call_args_list] == [
        (pool, farm, recent, today, "forecast"),
        (pool, farm, first, today - timedelta(days=1), "archive"),
    ]
    assert missing == [
        first + timedelta(days=i) for i in range((today - first).days + 1)
    ]


def test_water_endpoint(client: TestClient) -> None:
    app = FastAPI(lifespan=lifespan)
    app.include_router(water_api.router, prefix=BASE)

    farm = db.create(client.app.state.pool, client.app.state.cfg, db.NewField(**FIELD))
    path = f"{BASE}/{farm.id}/water-balance"
    with TestClient(app) as api:
        assert api.get(f"{BASE}/{uuid4()}/water-balance").status_code == 404
        assert api.get(path + "?from=bad").status_code == 422
        assert api.get(path + "?from=0001-01-01&to=9999-12-31").status_code == 422
        assert api.get(path + "?from=2026-12-11&to=2026-12-10").status_code == 422
        for i in (0, 20, 40, 55):
            db.save(app.state.pool, farm.id, observation(i, 0.5))
        db.save_weather(app.state.pool, farm.id, [weather(i, 1) for i in range(56)])
        response = api.get(path)
        assert response.status_code == 200
        data = response.json()
        assert len(data["weekly"]) == 8
        assert len(data["daily"]) == 56
        assert data["shortfall_since"] == str(DAY)
        assert data["total_shortfall_mm"] == pytest.approx(56 * (3.39025 - 0.8))
        assert data["rain_last_7_days_mm"] == 7
        assert data["estimated_need_mm"] == pytest.approx(2.59025)
        assert data["estimated_need_m3_ha"] == pytest.approx(25.9025)
        data = api.get(path + "?from=2026-10-31&to=2026-11-02").json()
        assert data["weather_missing_days"] == 1
        assert data["daily"][0]["weather_missing"]
        assert data["daily"][0]["precipitation"] is None
        assert data["daily"][0]["net_need_mm"] is None
        assert data["daily"][2]["ndvi"] == 0.5
        assert data["total_shortfall_mm"] is None
