import logging
from datetime import date, datetime
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from psycopg.types.json import Jsonb
from pydantic import BaseModel, StrictBool

from . import db, stress

logger = logging.getLogger(__name__)

type Threshold = Literal["slightly_drier", "drier"]


class Settings(BaseModel, extra="forbid"):
    enabled: StrictBool
    threshold: Threshold


class State(BaseModel):
    triggered: bool
    evaluated_on: date
    obs_date: date
    category: stress.Category
    z: float | None


class Alert(Settings):
    state: State | None = None


def read(pool: db.Pool, uid: UUID) -> Alert:
    with pool.connection() as conn:
        row = conn.execute(
            "SELECT alert_settings FROM fields WHERE id=%s", (uid,)
        ).fetchone()
    if not row:
        raise db.FieldDeleted("Field not found")
    return Alert.model_validate(
        row["alert_settings"] or {"enabled": False, "threshold": "drier"}
    )


def evaluate(pool: db.Pool, uid: UUID, settings: Settings | None = None) -> Alert:
    current = read(pool, uid)
    if settings is None and not current.enabled:
        return current
    chosen = settings or current
    rows = db.observations(pool, uid)
    selected = next(
        (row for row in reversed(rows) if row.usable and row.ndmi_mean is not None),
        None,
    )
    today = datetime.now(ZoneInfo("America/Argentina/Cordoba")).date()
    state = None
    if selected is not None and selected.ndmi_mean is not None:
        z = stress.compare(selected.obs_date, selected.ndmi_mean, rows).z
        category = stress.classify(z).category
        state = State(
            triggered=chosen.enabled and category in ("drier", chosen.threshold),
            evaluated_on=current.state.evaluated_on if current.state else today,
            obs_date=selected.obs_date,
            category=category,
            z=round(z, 4) if z is not None else None,
        )
    result = Alert(enabled=chosen.enabled, threshold=chosen.threshold, state=state)
    # Preserve the original evaluation date across repeat saves and daily runs.
    if result == current and (state or settings is None):
        return current
    if state:
        state.evaluated_on = today
    with pool.connection() as conn:
        # Daily evaluation must never overwrite settings saved during the comparison.
        updated = conn.execute(
            """UPDATE fields SET alert_settings=%s WHERE id=%s
            AND (%s OR ('{"state":null}'::jsonb || alert_settings)=%s)""",
            (
                Jsonb(result.model_dump(mode="json")),
                uid,
                settings is not None,
                Jsonb(current.model_dump(mode="json")),
            ),
        )
    if not updated.rowcount:
        return read(pool, uid)
    return result


def evaluate_all(pool: db.Pool) -> bool:
    with pool.connection() as conn:
        fields = conn.execute(
            """SELECT id FROM fields WHERE alert_settings @> '{"enabled":true}'
            ORDER BY created_at"""
        ).fetchall()
    success = True
    for field in fields:
        try:
            evaluate(pool, field["id"])
        except db.FieldDeleted:
            continue
        except Exception as exc:  # noqa: BLE001 - isolate failures by field.
            logger.error(
                "Alert evaluation failed for %s (%s)", field["id"], type(exc).__name__
            )
            success = False
    return success
