from datetime import date
from hashlib import sha256
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from surco_worker.pipeline.stats import Observation
from surco_worker.sectors import direction, driest
from surco_worker.stress import classify, compare

pytest_plugins = ("test_backend",)
BASE = "/api/v1/fields"


def test_ndvi_unchanged(client: TestClient, field: str) -> None:
    url = field + "/grid?date=2026-12-04"
    before = client.get(url)
    assert before.status_code == 200
    assert (
        sha256(before.content).hexdigest()
        == "8216a5bef9baa1aa75ff4d553b366838787f16a4139303e7cae47d20e70c9319"
    )
    assert client.get(field + "/status").status_code == 200
    after = client.get(url)
    assert before.content == after.content
    assert before.headers["etag"] == after.headers["etag"]
    assert before.headers["cache-control"] == after.headers["cache-control"]


def obs(day: str, mean: float | None, usable: bool = True) -> Observation:
    return Observation(
        date.fromisoformat(day), ("a",), "05", 10, 1, usable, ndmi_mean=mean
    )


def test_history() -> None:
    rows = [
        obs("2021-12-27", 0.1),
        obs("2022-01-10", 0.2),
        obs("2024-12-28", 0.3),
        obs("2025-01-03", 0.4),
        obs("2025-12-28", 1),
        obs("2026-01-01", 1),
        obs("2021-01-01", 1),
        obs("2024-12-26", 1),
        obs("2025-01-11", 1),
        obs("2024-01-01", 1, False),
        obs("2024-01-05", None),
    ]
    result = compare(date(2026, 1, 3), 0.1, rows)
    assert (result.sample_size, result.past_seasons) == (4, 2)
    assert result.z == pytest.approx(-1.161895)


def test_leap_and_season_boundary() -> None:
    rows = [
        obs("2023-02-21", 1),
        obs("2023-02-22", 1),
        obs("2023-03-07", 1),
        obs("2023-03-08", 1),
    ]
    assert compare(date(2024, 2, 29), 0, rows).sample_size == 2
    rows = [obs("2026-06-30", 1), obs("2026-07-01", 1)]
    assert compare(date(2026, 7, 2), 0, rows).sample_size == 1


@pytest.mark.parametrize(
    "years,means",
    [
        ([2025] * 4, [0, 1, 0, 1]),
        ([2024, 2025, 2025], [0, 1, 0]),
        ([2024, 2024, 2025, 2025], [1] * 4),
    ],
)
def test_insufficient(years: list[int], means: list[float]) -> None:
    rows = [
        obs(f"{year}-01-0{i}", mean)
        for i, (year, mean) in enumerate(zip(years, means), 1)
    ]
    result = compare(date(2026, 1, 3), 0, rows)
    assert result.z is None
    assert (result.sample_size, result.past_seasons) == (len(rows), len(set(years)))


@pytest.mark.parametrize(
    "z,key,colour",
    [
        (-1.00001, "drier", "dry-text"),
        (-1, "drier", "dry-text"),
        (-0.99999, "slightly_drier", "dry-text"),
        (-0.5, "slightly_drier", "dry-text"),
        (-0.50001, "slightly_drier", "dry-text"),
        (-0.49999, "usual", "ink"),
        (None, "not_enough_history", "ink"),
    ],
)
def test_categories(z: float | None, key: str, colour: str) -> None:
    status = classify(z)
    assert (status.category, status.headline_key, status.colour) == (key, key, colour)


def test_wedges() -> None:
    labels = [
        "north",
        "north-east",
        "east",
        "south-east",
        "south",
        "south-west",
        "west",
        "north-west",
    ]
    for i, label in enumerate(labels):
        edge = (i * 45 - 22.5) % 360
        assert direction(edge) == label
        assert direction(edge - 0.001) == labels[i - 1]


def test_sector_thresholds() -> None:
    rest = [(0.0, -1.0, 0.20333333333333334)] * 9
    sector = driest([(1.0, 1.0, 0.17), *rest])
    assert sector and sector.label == "north-east"
    assert sector.ndmi_mean == pytest.approx(0.17)
    assert sector.field_mean == pytest.approx(0.2)
    assert driest([(1.0, 1.0, 0.171), *rest]) is None
    assert driest([(1.0, 1.0, 0.0), *rest, rest[0]]) is None
    assert driest([]) is None


def test_status(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    url = field + "/status"
    assert client.get(f"{BASE}/{uuid4()}/status").status_code == 404
    assert client.get(url + "?date=2026-12-11").status_code == 409
    assert client.get(url + "?date=2026-12-10").status_code == 404
    assert client.get(url + "?date=bad").status_code == 422
    response = client.get(url)
    assert response.status_code == 200
    data = response.json()
    assert data["date"] == "2026-12-04"
    assert data["z"] is None
    assert data["category"] == data["headline_key"] == "not_enough_history"
    assert data["colour"] == "ink"
    assert data["sample_size"] == data["past_seasons"] == 0
    monkeypatch.setattr("surco_worker.grid.search", None)
    assert client.get(url + "?date=2026-12-04").json() == data
