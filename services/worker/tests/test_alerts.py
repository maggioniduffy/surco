from datetime import date
from uuid import UUID, uuid4

import pytest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from test_backend import FIELD

from surco_worker import db
from surco_worker.main import app
from surco_worker.pipeline.stats import Observation

pytest_plugins = ("test_backend",)
BASE = "/api/v1/fields"
ON = {"enabled": True, "threshold": "drier"}


@pytest.fixture
def uid(client: TestClient) -> UUID:
    return create_field()


def create_field() -> UUID:
    return db.create(
        app.state.pool, db.Settings(field_cap=5), db.NewField.model_validate(FIELD)
    ).id


def sample(uid: UUID, day: str, mean: float, usable: bool = True) -> None:
    db.save(
        app.state.pool,
        uid,
        Observation(
            date.fromisoformat(day), ("a",), "05", 10, 1, usable, ndmi_mean=mean
        ),
    )


def test_settings(client: TestClient, uid: UUID) -> None:
    field = f"{BASE}/{uid}"
    before = client.get(field).json()
    url = field + "/alerts"
    assert client.get(url).json() == {
        "enabled": False,
        "threshold": "drier",
        "state": None,
    }
    saved = client.put(url, json=ON)
    assert saved.status_code == 200
    assert saved.json() == {**ON, "state": None}
    assert client.put(url, json={**ON, "threshold": "usual"}).status_code == 422
    assert client.put(url, json={**ON, "state": {}}).status_code == 422
    assert client.get(url).json() == saved.json()
    assert client.get(field).json() == before
    missing = f"{BASE}/{uuid4()}/alerts"
    assert (
        client.get(missing).status_code
        == client.put(missing, json=ON).status_code
        == 404
    )


@pytest.mark.parametrize("threshold", ["drier", "slightly_drier"])
@pytest.mark.parametrize(
    "mean,category,z",
    [
        (0.1, "drier", -1.299),
        (0.2, "slightly_drier", -0.866),
        (0.4, "usual", 0.0),
        (None, "not_enough_history", None),
    ],
)
def test_trigger(
    client: TestClient,
    uid: UUID,
    threshold: str,
    mean: float | None,
    category: str,
    z: float | None,
) -> None:
    if mean is not None:
        for year in (2024, 2025):
            sample(uid, f"{year}-12-03", 0.2)
            sample(uid, f"{year}-12-05", 0.6)
    sample(uid, "2026-12-04", mean or 0.1)
    sample(uid, "2026-12-11", 0.9, False)
    url = f"{BASE}/{uid}/alerts"
    body = {"enabled": True, "threshold": threshold}
    saved = client.put(url, json=body)
    assert saved.status_code == 200
    state = saved.json()["state"]
    assert state == {
        "triggered": category in ("drier", threshold),
        "evaluated_on": date.fromisoformat(state["evaluated_on"]).isoformat(),
        "obs_date": "2026-12-04",
        "category": category,
        "z": z,
    }
    assert client.get(url).json() == saved.json()
    with app.state.pool.connection() as conn:
        conn.execute(
            """UPDATE fields SET alert_settings=jsonb_set(
            alert_settings, '{state,evaluated_on}', '"2026-12-05"') WHERE id=%s""",
            (uid,),
        )
    state["evaluated_on"] = "2026-12-05"
    assert client.put(url, json=body).json() == {**body, "state": state}
    if category == "slightly_drier":
        changed = "drier" if threshold == "slightly_drier" else "slightly_drier"
        updated = client.put(url, json={**body, "threshold": changed})
        assert updated.json()["state"]["triggered"] == (changed == "slightly_drier")
    assert not client.put(url, json={**body, "enabled": False}).json()["state"][
        "triggered"
    ]


def test_daily(client: TestClient, uid: UUID) -> None:
    from surco_worker import alerts

    other = create_field()
    disabled = create_field()
    with app.state.pool.connection() as conn:
        conn.execute(
            """UPDATE fields SET alert_settings='{"enabled":true,"threshold":"invalid"}' WHERE id=%s""",
            (uid,),
        )
    url = f"{BASE}/{other}/alerts"
    client.put(url, json=ON)
    sample(other, "2026-12-04", 0.2)
    sample(disabled, "2026-12-04", 0.2)
    assert not alerts.evaluate_all(app.state.pool)
    state = client.get(url).json()["state"]
    assert state["obs_date"] == "2026-12-04"
    assert not state["triggered"]
    assert client.get(f"{BASE}/{disabled}/alerts").json()["state"] is None


def test_put_retries_after_daily_update(
    client: TestClient, uid: UUID, monkeypatch: pytest.MonkeyPatch
) -> None:
    from surco_worker import alerts

    url = f"{BASE}/{uid}/alerts"
    sample(uid, "2026-12-01", 0.3)
    assert client.put(url, json=ON).status_code == 200
    observations = db.observations

    def run_daily_after_read(pool: db.Pool, field_id: UUID) -> list[Observation]:
        rows = observations(pool, field_id)
        monkeypatch.setattr(db, "observations", observations)
        sample(field_id, "2026-12-04", 0.2)
        assert alerts.evaluate_all(pool)
        state = alerts.read(pool, field_id).state
        assert state and state.obs_date == date(2026, 12, 4)
        return rows

    monkeypatch.setattr(db, "observations", run_daily_after_read)
    saved = client.put(url, json={**ON, "threshold": "slightly_drier"})
    assert saved.status_code == 200
    assert client.get(url).json() == saved.json()
    assert saved.json()["threshold"] == "slightly_drier"
    assert saved.json()["state"]["obs_date"] == "2026-12-04"


def test_put_allowed_by_cors() -> None:
    # Browsers preflight PUT /alerts; the CORS policy must allow it.
    cors = next(m for m in app.user_middleware if m.cls is CORSMiddleware)
    assert "PUT" in cors.kwargs["allow_methods"]
