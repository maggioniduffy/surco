import json
from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from hashlib import sha256
from math import prod, sqrt

import numpy as np
from pydantic import BaseModel
from pyproj import Transformer
from rasterio.transform import from_bounds

from .db import Farm, FieldDeleted, Pool, lock_field
from .pipeline import read
from .pipeline.geometry import project
from .pipeline.indices import difference, reflectance
from .pipeline.mask import footprint, valid_pixels
from .pipeline.search import search
from .pipeline.stats import Observation

VERSION = "c1-v2"
# 14,400 cells × 5 bytes × 4/3 base64 expansion leaves 4 KB for JSON.
MAX_CELLS = 14_400
type Corner = tuple[float, float]


class Grid(BaseModel):
    date: date
    width: int
    height: int
    bounds: tuple[Corner, Corner, Corner, Corner]
    ndvi: str
    inside: str
    validPct: int


def render(farm: Farm, row: Observation) -> bytes:
    polygon = farm.polygon
    item = next(
        i
        for i in search(polygon.bounds, f"{row.obs_date}/{row.obs_date}")
        if i.id == row.scene_ids[0]
    )
    epsg = int(item.properties["proj:code"].split(":")[1])
    full = project(polygon, epsg, 0)
    bounds, shape, grid = read.window([full.buffer(300)])
    if prod(shape) > MAX_CELLS:
        scale = sqrt(MAX_CELLS / prod(shape))
        shape = (max(1, int(shape[0] * scale)), max(1, int(shape[1] * scale)))
        grid = from_bounds(*bounds, shape[1], shape[0])
    inside = footprint(full, shape, grid)
    red, nir, scl = (read.band(item, k, bounds, shape) for k in ("red", "nir", "scl"))
    vi = difference(
        reflectance(nir, row.processing_baseline, False),
        reflectance(red, row.processing_baseline, False),
    )
    vi[~valid_pixels((red != 0) & (nir != 0), scl)] = np.nan
    w, s, e, n = bounds
    corner = Transformer.from_crs(epsg, 4326, always_xy=True).transform
    return (
        Grid(
            date=row.obs_date,
            width=shape[1],
            height=shape[0],
            bounds=(corner(w, n), corner(e, n), corner(e, s), corner(w, s)),
            ndvi=b64encode(vi.astype("<f4").tobytes()).decode(),
            inside=b64encode(inside.astype("u1").tobytes()).decode(),
            validPct=round(float(np.isfinite(vi[inside]).mean()) * 100)
            if inside.any()
            else 0,
        )
        .model_dump_json()
        .encode()
    )


def cached(
    pool: Pool,
    raster: ThreadPoolExecutor,
    farm: Farm,
    row: Observation,
    *,
    stop_on_delete: bool = False,
) -> tuple[bytes, str]:
    key = (farm.id, row.obs_date, VERSION)
    with pool.connection() as db:
        hit = db.execute(
            "SELECT payload,etag FROM grid_cache WHERE field_id=%s AND obs_date=%s AND version=%s",
            key,
        ).fetchone()
        if hit:
            return hit["payload"], hit["etag"]
    payload = raster.submit(render, farm, row).result()
    etag = '"' + sha256(payload).hexdigest() + '"'
    with pool.connection() as db:
        try:
            lock_field(db, farm.id)
        except FieldDeleted:
            if stop_on_delete:
                raise
            return payload, etag
        db.execute(
            """INSERT INTO grid_cache SELECT field_id,obs_date,%s,%s,%s FROM observations WHERE field_id=%s AND obs_date=%s AND scene_ids=%s AND processing_baseline=%s ON CONFLICT DO NOTHING""",
            (
                VERSION,
                payload,
                etag,
                farm.id,
                row.obs_date,
                list(row.scene_ids),
                row.processing_baseline,
            ),
        )
    return payload, etag


def prefetch(pool: Pool, raster: ThreadPoolExecutor, farm: Farm, day: date) -> None:
    from .db import observations

    usable = [row for row in observations(pool, farm.id) if row.usable]
    for index, row in enumerate(usable):
        if row.obs_date == day:
            for neighbor in usable[max(0, index - 1) : index + 2]:
                if neighbor.obs_date != day:
                    try:
                        cached(pool, raster, farm, neighbor)
                    except Exception as exc:  # noqa: BLE001 - speculative cache fills are best effort.
                        print(
                            json.dumps(
                                {
                                    "event": "prefetch_failed",
                                    "field": str(farm.id),
                                    "date": str(neighbor.obs_date),
                                    "error": type(exc).__name__,
                                }
                            ),
                            flush=True,
                        )
            break
