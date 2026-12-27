from collections.abc import Iterator
from uuid import UUID

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient
from test_backend import BASE, FIELD

from surco_worker import db, jobs
from surco_worker.main import app

pytest_plugins = ("test_backend",)
JOB = "projects/demo/locations/us-west1/jobs/backfill"


@pytest.fixture
def starts(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> list[httpx.Request]:
    """Run the API as on Cloud Run and record the requests that start the job."""
    app.state.cfg = app.state.cfg.model_copy(update={"backfill_job": JOB})
    sent: list[httpx.Request] = []

    def get(url: str, **kwargs: object) -> httpx.Response:
        assert kwargs["headers"] == {"Metadata-Flavor": "Google"}
        return httpx.Response(
            200, request=httpx.Request("GET", url), json={"access_token": "token"}
        )

    def post(url: str, headers: dict[str, str], **kwargs: object) -> httpx.Response:
        sent.append(httpx.Request("POST", url, headers=headers))
        return httpx.Response(200, request=sent[-1], json={})

    monkeypatch.setattr("surco_worker.cloud.httpx.get", get)
    monkeypatch.setattr("surco_worker.cloud.httpx.post", post)
    return sent


def status(uid: str) -> str:
    return db.fields(app.state.pool, UUID(uid))[0].backfill_status


def set_status(value: str) -> None:
    with app.state.pool.connection() as conn:
        conn.execute("UPDATE fields SET backfill_status=%s", (value,))


def test_create_starts_job(client: TestClient, starts: list[httpx.Request]) -> None:
    response = client.post(BASE, json=FIELD)
    assert response.status_code == 201
    assert response.json()["backfill_status"] == "pending"
    assert [str(r.url) for r in starts] == [f"https://run.googleapis.com/v2/{JOB}:run"]
    assert starts[0].headers["authorization"] == "Bearer token"
    # The API leaves the work to the job.
    assert status(response.json()["id"]) == "pending"


def test_failed_start_can_be_retried(
    client: TestClient, starts: list[httpx.Request], monkeypatch: pytest.MonkeyPatch
) -> None:
    def refuse(url: str, **kwargs: object) -> httpx.Response:
        return httpx.Response(403, request=httpx.Request("POST", url))

    with monkeypatch.context() as patch:
        patch.setattr("surco_worker.cloud.httpx.post", refuse)
        response = client.post(BASE, json=FIELD)
    assert response.status_code == 201
    record = response.json()
    assert record["backfill_status"] == "failed"
    assert record["backfill_error"] == "Could not start the backfill"

    retry = client.post(f"{BASE}/{record['id']}/backfill")
    assert retry.status_code == 202
    assert retry.json()["backfill_status"] == "pending"
    assert retry.json()["backfill_error"] is None
    assert len(starts) == 1


def test_rerun_leaves_a_running_field(
    client: TestClient, field: str, starts: list[httpx.Request]
) -> None:
    set_status("running")
    assert client.post(field + "/backfill").json()["backfill_status"] == "running"
    assert len(starts) == 1


def run(monkeypatch: pytest.MonkeyPatch, command: str) -> None:
    monkeypatch.setattr("sys.argv", ["surco-worker", command])
    jobs.main()


@pytest.mark.parametrize("before", ["pending", "running"])
def test_backfill_command(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch, before: str
) -> None:
    """A queued field and one left behind by a stopped job are both finished."""
    set_status(before)
    run(monkeypatch, "backfill")
    assert client.get(field).json()["backfill_status"] == "done"
    assert len(client.get(field + "/observations").json()) == 2


def test_backfill_command_skips_failed(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_status("failed")
    run(monkeypatch, "backfill")
    assert client.get(field).json()["backfill_status"] == "failed"


def test_one_backfill_runner(
    client: TestClient, field: str, database: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_status("pending")
    with psycopg.connect(database, autocommit=True) as other:
        other.execute("SELECT pg_advisory_lock(%s)", (jobs.QUEUE_LOCK,))
        run(monkeypatch, "backfill")
        assert client.get(field).json()["backfill_status"] == "pending"
    run(monkeypatch, "backfill")
    assert client.get(field).json()["backfill_status"] == "done"


def test_field_queued_as_the_runner_stops(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A job started while the lock is held exits, so the runner must look again."""
    original = jobs.drain
    calls = 0

    def drain(*args: object) -> None:
        nonlocal calls
        calls += 1
        original(*args)  # type: ignore[arg-type]
        if calls == 1:
            set_status("pending")

    monkeypatch.setattr(jobs, "drain", drain)
    set_status("pending")
    run(monkeypatch, "backfill")
    assert calls == 2
    assert client.get(field).json()["backfill_status"] == "done"


@pytest.fixture
def busy(field: str, database: str) -> Iterator[None]:
    uid = field.split("/")[-1]
    with psycopg.connect(database, autocommit=True) as other:
        other.execute("SELECT pg_advisory_lock(hashtextextended(%s,0))", (uid,))
        yield


@pytest.mark.parametrize("command", ["daily", "backfill"])
def test_field_held_by_another_job(
    client: TestClient,
    field: str,
    busy: None,
    monkeypatch: pytest.MonkeyPatch,
    command: str,
) -> None:
    set_status("running")
    run(monkeypatch, command)
    assert client.get(field).json()["backfill_status"] == "running"


@pytest.mark.parametrize(
    "before,full",
    [("done", False), ("failed", True), ("pending", True), ("running", True)],
)
def test_daily_completes_unfinished_fields(
    client: TestClient,
    field: str,
    monkeypatch: pytest.MonkeyPatch,
    before: str,
    full: bool,
) -> None:
    """An incremental run would mark an interrupted backfill done with gaps."""
    intervals: list[str] = []

    def search(bounds: object, interval: str) -> Iterator[object]:
        intervals.append(interval)
        return iter(())

    monkeypatch.setattr(jobs, "search", search)
    set_status(before)
    run(monkeypatch, "daily")
    assert intervals[0].split("-")[1:3] == (
        ["07", "01/2026"] if full else ["12", "06/2026"]
    )
    assert client.get(field).json()["backfill_status"] == "done"


def test_last_daily_run(
    client: TestClient, field: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert client.get("/health").json()["last_daily_run"] is None
    run(monkeypatch, "daily")
    first = client.get("/health").json()["last_daily_run"]
    assert first is not None

    def unavailable(*args: object) -> None:
        raise TimeoutError

    monkeypatch.setattr(jobs, "search", unavailable)
    with pytest.raises(SystemExit):
        run(monkeypatch, "daily")
    assert client.get("/health").json()["last_daily_run"] == first


def test_no_prefetch_after_the_response(
    client: TestClient,
    field: str,
    starts: list[httpx.Request],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    called = []
    monkeypatch.setattr("surco_worker.main.prefetch", lambda *args: called.append(args))
    assert client.get(field + "/grid?date=2026-12-04").status_code == 200
    assert called == []


def test_rate_limit_per_forwarded_client(client: TestClient) -> None:
    app.state.cfg = app.state.cfg.model_copy(update={"k_service": "api"})

    def post(address: str) -> int:
        headers = {"X-Forwarded-For": address}
        return client.post(BASE, json={}, headers=headers).status_code

    assert [post("198.51.100.1") for _ in range(11)] == [422] * 10 + [429]
    assert post("198.51.100.2") == 422
    # Entries a caller adds come first and don't reset the limit.
    assert post("203.0.113.9, 198.51.100.1") == 429


def test_forwarded_header_ignored_locally(client: TestClient) -> None:
    codes = [
        client.post(
            BASE, json={}, headers={"X-Forwarded-For": f"198.51.100.{i}"}
        ).status_code
        for i in range(11)
    ]
    assert codes[-1] == 429
