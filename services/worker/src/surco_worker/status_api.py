from datetime import date as Date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel

from . import db, grid
from .sectors import Sector, driest
from .stress import Category, Colour, classify, compare

router = APIRouter()


class Status(BaseModel):
    date: Date
    ndmi_mean: float
    z: float | None
    category: Category
    headline_key: Category
    headline: str
    colour: Colour
    past_seasons: int
    sample_size: int
    driest_sector: Sector | None


@router.get("/{uid}/status")
def status(
    uid: UUID, request: Request, day: Annotated[Date | None, Query(alias="date")] = None
) -> Status:
    state = request.app.state
    farms = db.fields(state.pool, uid)
    if not farms:
        raise HTTPException(404, "Field not found")
    rows = db.observations(state.pool, uid, end=day or Date.max)
    if day is None:
        selected = next(
            (row for row in reversed(rows) if row.usable and row.ndmi_mean is not None),
            None,
        )
    else:
        selected = rows[-1] if rows and rows[-1].obs_date == day else None
    if selected is None:
        raise HTTPException(404, "Observation not found")
    if not selected.usable or selected.ndmi_mean is None:
        raise HTTPException(409, "Observation is not usable")
    result = compare(selected.obs_date, selected.ndmi_mean, rows)
    headline = classify(result.z)
    payload, _ = grid.cached(
        state.pool, state.raster, farms[0], selected, moisture=True
    )
    return Status(
        date=selected.obs_date,
        ndmi_mean=selected.ndmi_mean,
        z=round(result.z, 4) if result.z is not None else None,
        category=headline.category,
        headline_key=headline.headline_key,
        headline=headline.text,
        colour=headline.colour,
        past_seasons=result.past_seasons,
        sample_size=result.sample_size,
        driest_sector=driest(grid.MoistureGrid.model_validate_json(payload).pixels),
    )
