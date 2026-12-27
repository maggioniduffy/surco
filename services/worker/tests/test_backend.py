import base64
import json
from collections.abc import Iterator
from pathlib import Path
from unittest.mock import patch

import httpx
import numpy as np
import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from pystac import Item
from shapely.geometry import box, mapping

from surco_worker.main import app
from surco_worker.migrate import migrate

ROOT = Path(__file__).resolve().parents[3]
BASE = "/api/v1/fields"
FIELD = {"name": "Test", "geom": mapping(box(-63.938, -31.076, -63.936, -31.074))}


@pytest.fixture(scope="module")
def database() -> str:
    from dotenv import dotenv_values

    url = dotenv_values(ROOT / ".env")["DATABASE_URL"]
    assert url
    assert conninfo_to_dict(url).get("host") in {"127.0.0.1", "localhost", "::1"}
    with psycopg.connect(url, autocommit=True) as db:
        if not db.execute(
            "select 1 from pg_database where datname='surco_test'"
        ).fetchone():
            db.execute("create database surco_test")
    dsn = make_conninfo(url, dbname="surco_test")
    with patch.dict("os.environ", DATABASE_URL=dsn):
        migrate(ROOT / "infra/db")
    return dsn


@pytest.fixture
def client(database: str, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    with psycopg.connect(database) as db:
        assert db.info.dbname == "surco_test"
        db.execute("truncate fields, job_runs cascade")
    monkeypatch.setenv("DATABASE_URL", database)
    monkeypatch.setenv("FIELD_CAP", "1")
    with TestClient(app) as c:
        yield c


def test_health(client: TestClient) -> None:
    for route in ("/health", "/api/v1/health"):
        response = client.get(route)
        assert response.status_code == 200 and response.json() == {
            "status": "ok",
            "last_daily_run": None,
        }
        assert response.headers["x-request-id"]


@pytest.mark.parametrize(
    "poly",
    [box(0, 0, 1, 1), box(-64, -31, -63, -30), box(-64, -31, -63.99999, -30.99999)],
)
def test_polygon(client: TestClient, poly: object) -> None:
    assert client.post(BASE, json={**FIELD, "geom": mapping(poly)}).status_code == 422


def test_crossing(client: TestClient) -> None:
    ring = [[-64, -31], [-63.99, -31.01], [-63.99, -31], [-64, -31.01], [-64, -31]]
    assert (
        client.post(
            BASE, json={"name": "X", "geom": {"type": "Polygon", "coordinates": [ring]}}
        ).status_code
        == 422
    )


@pytest.fixture
def field(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> str:
    from surco_worker import jobs

    samples = [
        json.loads(p.read_text())
        for p in sorted(Path(__file__).with_name("fixtures").glob("*.json"))
    ]
    scenes = [
        Item.from_dict(
            {
                "type": "Feature",
                "stac_version": "1.0.0",
                "id": s["id"],
                "collection": "sentinel-2-c1-l2a",
                "geometry": None,
                "bbox": None,
                "properties": s["properties"],
                "assets": {},
                "links": [],
            }
        )
        for s in samples
    ]
    monkeypatch.setattr(jobs, "search", lambda *args: iter(scenes))
    monkeypatch.setattr("surco_worker.grid.search", lambda *args: iter(scenes))

    def band(
        item: Item, key: str, bounds: tuple[int, ...], shape: tuple[int, int]
    ) -> np.ndarray:
        data = np.resize(
            np.array(samples[scenes.index(item)][key], dtype=np.uint16), shape
        )
        if key == "scl":
            data[0] = 0
        return data

    monkeypatch.setattr("surco_worker.pipeline.read.band", band)

    def weather(url: str, **kwargs: object) -> httpx.Response:
        return httpx.Response(
            200,
            request=httpx.Request("GET", url),
            json={
                "daily": {
                    "time": ["2026-12-08"],
                    "et0_fao_evapotranspiration": [6.65],
                    "precipitation_sum": [9.2 if "archive" in url else 0],
                    "temperature_2m_min": [19.6],
                    "temperature_2m_max": [30.6],
                }
            },
        )

    monkeypatch.setattr(httpx, "get", weather)
    response = client.post(BASE, json=FIELD)
    assert response.status_code == 201
    return BASE + "/" + response.json()["id"]


def test_cap(client: TestClient, field: str) -> None:
    assert client.post(BASE, json=FIELD).status_code == 429
    assert len(client.get(BASE).json()) == 1
    assert client.delete(field).status_code == 204
    assert client.get(field).status_code == 404


def test_rerun(client: TestClient, field: str) -> None:
    before = client.get(field + "/observations").json()
    assert len(before) == 2
    assert before[0]["scene_ids"] == ["S2B_T20JML_20261204T141207_L2A"]
    assert client.post(field + "/backfill").status_code == 202
    assert client.get(field).json()["backfill_status"] == "done"
    assert client.get(field + "/observations").json() == before
    assert len(client.get(field + "/observations?from=2026-12-10").json()) == 1


def test_weather(client: TestClient, field: str) -> None:
    rows = client.get(field + "/weather").json()
    assert (
        len(rows) == 1
        and rows[0]["source"] == "archive"
        and rows[0]["precip_mm"] == pytest.approx(9.2)
    )


def test_grid(client: TestClient, field: str) -> None:
    url = field + "/grid?date=2026-12-04"
    r = client.get(url)
    assert r.status_code == 200
    g = r.json()
    assert set(g) == {"date", "width", "height", "bounds", "ndvi", "inside", "validPct"}
    assert g["date"] == "2026-12-04" and g["validPct"] == 100
    tl, tr, br, bl = g["bounds"]
    assert tl[0] < tr[0] and bl[0] < br[0] and tl[1] > bl[1] and tr[1] > br[1]
    vi = np.frombuffer(base64.b64decode(g["ndvi"]), dtype="<f4")
    inside = np.frombuffer(base64.b64decode(g["inside"]), dtype="u1")
    assert len(vi) == len(inside) == g["width"] * g["height"]
    assert (
        set(inside) == {0, 1} and np.isnan(vi[0]) and np.isfinite(vi[inside == 1]).all()
    )
    assert "immutable" in r.headers["cache-control"]
    assert (
        client.get(url, headers={"If-None-Match": r.headers["etag"]}).status_code == 304
    )
    assert client.get(field + "/grid?date=2026-12-11").status_code == 409
    assert client.get(field + "/grid?date=2026-12-10").status_code == 404


def test_grid_budget(client: TestClient, field: str) -> None:
    # A 129 ha pivot needs a smaller display grid than its native 10 m window.
    assert client.delete(field).status_code == 204
    response = client.post(
        BASE,
        json={
            "name": "Large",
            "geom": mapping(box(-63.944, -31.081, -63.930, -31.069)),
        },
    )
    assert response.status_code == 201
    url = BASE + "/" + response.json()["id"] + "/grid?date=2026-12-04"
    grid = client.get(url)
    assert grid.status_code == 200
    assert len(grid.content) < 100_000
    assert abs(grid.json()["width"] - grid.json()["height"]) < 4


def test_daily_twice(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from surco_worker.jobs import main

    monkeypatch.setattr("sys.argv", ["surco-worker", "daily"])
    for _ in range(2):
        main()
        assert len(client.get(field + "/observations").json()) == 2
        rows = client.get(field + "/weather").json()
        assert len(rows) == 1 and rows[0]["source"] == "archive"


def test_rate_limit(client: TestClient) -> None:
    for _ in range(10):
        assert client.post(BASE, json={}).status_code == 422
    assert client.post(BASE, json={}).status_code == 429


def test_reprocessed(client: TestClient, field: str) -> None:
    from dataclasses import replace
    from uuid import UUID

    from surco_worker.db import observations, save

    uid = UUID(field.split("/")[-1])
    pool = app.state.pool
    winner = observations(pool, uid)[0]
    newer = replace(winner, processing_baseline="06.00", scene_ids=("newer",))
    save(pool, uid, newer)
    save(pool, uid, winner)
    assert observations(pool, uid)[0] == newer
    assert len(client.get(field + "/observations").json()) == 2


def test_prefetch(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    from dataclasses import replace
    from datetime import timedelta
    from uuid import UUID

    from surco_worker import grid
    from surco_worker.db import observations, save

    uid = UUID(field.split("/")[-1])
    pool = app.state.pool
    row = observations(pool, uid)[0]
    for days in (-1, 1):
        save(pool, uid, replace(row, obs_date=row.obs_date + timedelta(days=days)))
    rendered = []

    def render(farm: object, row: object) -> bytes:
        rendered.append(row)
        return b"{}"

    monkeypatch.setattr(grid, "render", render)
    assert client.get(field + "/grid?date=2026-12-04").status_code == 200
    assert len(rendered) == 3
    assert client.get(field + "/grid?date=2026-12-05").status_code == 200
    assert len(rendered) == 3


def test_same_id_new_baseline(client: TestClient, field: str) -> None:
    from surco_worker import jobs

    for scene in jobs.search((0, 0, 0, 0), ""):
        scene.properties["s2:processing_baseline"] = "06.00"
    assert client.post(field + "/backfill").status_code == 202
    rows = client.get(field + "/observations").json()
    assert len(rows) == 2
    assert all(row["processing_baseline"] == "06.00" for row in rows)


def test_retry_interrupted_backfill(client: TestClient, field: str) -> None:
    with app.state.pool.connection() as db:
        db.execute("UPDATE fields SET backfill_status='running'")
    assert client.post(field + "/backfill").status_code == 202
    assert client.get(field).json()["backfill_status"] == "done"


def test_deleted_during_update(
    client: TestClient,
    field: str,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    from surco_worker import jobs

    pool = app.state.pool
    farm = jobs.fields(pool)[0]
    scenes = list(jobs.search((0, 0, 0, 0), ""))
    scenes[0].properties["s2:processing_baseline"] = "06.00"

    def search(*args: object) -> Iterator[Item]:
        assert client.delete(field).status_code == 204
        yield scenes[0]

    monkeypatch.setattr(jobs, "search", search)
    capsys.readouterr()
    result = jobs.update(pool, app.state.raster, app.state.cfg, farm)
    assert "error" not in capsys.readouterr().out
    assert result is True
    with pool.connection() as db:
        for query in (
            "SELECT 1 FROM fields WHERE id=%s",
            "SELECT 1 FROM observations WHERE field_id=%s",
            "SELECT 1 FROM grid_cache WHERE field_id=%s",
            "SELECT 1 FROM weather_daily WHERE field_id=%s",
        ):
            assert db.execute(query, (farm.id,)).fetchone() is None


def test_failure_is_recorded(
    client: TestClient,
    field: str,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def unavailable(*args: object) -> None:
        raise TimeoutError("upstream unavailable")

    monkeypatch.setattr("surco_worker.jobs.search", unavailable)
    assert client.post(field + "/backfill").status_code == 202
    record = client.get(field).json()
    assert record["backfill_status"] == "failed"
    assert "TimeoutError" in record["backfill_error"]
    assert (
        json.dumps({"field": record["id"], "error": "TimeoutError during update"})
        in capsys.readouterr().out
    )


def test_stalled_stac(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    from threading import Thread
    from time import monotonic, sleep

    from surco_worker.pipeline import search

    attempts = []

    class Stall(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            attempts.append(monotonic())
            sleep(0.7)

    monkeypatch.setattr("surco_worker.jobs.weather", lambda *args: None)
    monkeypatch.setattr(search, "TIMEOUT", (0.1, 0.05), raising=False)
    monkeypatch.setattr(search, "BACKOFF", 0.01, raising=False)
    with ThreadingHTTPServer(("127.0.0.1", 0), Stall) as server:
        monkeypatch.setattr(
            search, "ENDPOINT", f"http://127.0.0.1:{server.server_port}"
        )
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            response = client.post(BASE, json=FIELD)
            record = client.get(BASE + "/" + response.json()["id"]).json()
            assert record["backfill_status"] == "failed"
            assert (
                "STAC" in record["backfill_error"]
                and "timeout" in record["backfill_error"].lower()
            )
            assert len(attempts) == 3 and monotonic() - attempts[0] < 0.7
        finally:
            server.shutdown()
            thread.join()


def test_transient_band_and_weather(monkeypatch: pytest.MonkeyPatch) -> None:
    from rasterio.errors import RasterioIOError

    from surco_worker.pipeline.network import retry

    delays: list[float] = []
    monkeypatch.setattr("surco_worker.pipeline.network.sleep", delays.append)
    errors = [RasterioIOError("read failed"), httpx.ReadTimeout("read timed out")]

    def read() -> str:
        if errors:
            raise errors.pop(0)
        return "data"

    assert retry("upstream", read) == "data"
    assert delays == [1, 2]
