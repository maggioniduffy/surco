from uuid import UUID

from fastapi import APIRouter, HTTPException, Request

from . import alerts, db

router = APIRouter()


@router.get("/{uid}/alerts")
def get_alert(uid: UUID, request: Request) -> alerts.Alert:
    try:
        return alerts.read(request.app.state.pool, uid)
    except db.FieldDeleted as exc:
        raise HTTPException(404, "Field not found") from exc


@router.put("/{uid}/alerts")
def put_alert(uid: UUID, settings: alerts.Settings, request: Request) -> alerts.Alert:
    try:
        return alerts.evaluate(request.app.state.pool, uid, settings)
    except db.FieldDeleted as exc:
        raise HTTPException(404, "Field not found") from exc
