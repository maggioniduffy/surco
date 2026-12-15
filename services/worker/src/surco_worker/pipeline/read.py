from datetime import UTC
from math import ceil, floor

import numpy as np
import rasterio
from numpy.typing import NDArray
from pystac import Item
from rasterio import Affine
from rasterio.enums import Resampling
from shapely import Polygon, total_bounds

from .geometry import project
from .indices import indices, reflectance
from .mask import footprint, valid_pixels
from .network import retry
from .search import C1
from .stats import Observation, summarize

COG_OPTIONS = {
    "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
    "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif",
    "CPL_VSIL_CURL_USE_HEAD": "NO",
    "GDAL_HTTP_CONNECTTIMEOUT": "10",
    "GDAL_HTTP_MAX_RETRY": "1",
    "GDAL_HTTP_RETRY_DELAY": "2",
    "GDAL_HTTP_TIMEOUT": "45",
    "GDAL_CACHEMAX": 128 * 1024**2,
}


def observe(item: Item, fields: list[Polygon]) -> list[Observation]:
    props = item.properties
    baseline = props["s2:processing_baseline"]
    applied = (
        False if item.collection_id == C1 else props["earthsearch:boa_offset_applied"]
    )
    if item.datetime is None:
        raise ValueError(f"Missing acquisition time for {item.id}")
    day = item.datetime.astimezone(UTC).date()
    interiors = [
        project(field, int(props["proj:code"].removeprefix("EPSG:")))
        for field in fields
    ]
    bounds, shape, grid = window(interiors)
    red, nir, swir, scl = (
        band(item, key, bounds, shape) for key in ("red", "nir", "swir16", "scl")
    )
    vi, mi = indices(*(reflectance(b, baseline, applied) for b in (red, nir, swir)))
    rows = []
    for field in interiors:
        inside = footprint(field, shape, grid)
        valid = valid_pixels(inside, scl)
        rows.append(
            summarize(day, item.id, baseline, int(inside.sum()), vi[valid], mi[valid])
        )
    return rows


type Bounds = tuple[int, int, int, int]


def window(interiors: list[Polygon]) -> tuple[Bounds, tuple[int, int], Affine]:
    # Snap outwards to whole 20 m cells so each SCL pixel covers exactly 2x2.
    left, bottom, right, top = total_bounds(interiors)
    bounds = (
        floor(left / 20) * 20,
        floor(bottom / 20) * 20,
        ceil(right / 20) * 20,
        ceil(top / 20) * 20,
    )
    west, south, east, north = bounds
    shape = ((north - south) // 10, (east - west) // 10)
    grid = rasterio.transform.from_origin(west, north, 10, 10)

    return bounds, shape, grid


def band(
    item: Item, key: str, bounds: Bounds, shape: tuple[int, int]
) -> NDArray[np.uint16]:
    return retry(f"COG {item.id} {key}", lambda: _band(item, key, bounds, shape))


def _band(
    item: Item, key: str, bounds: Bounds, shape: tuple[int, int]
) -> NDArray[np.uint16]:
    with rasterio.Env(**COG_OPTIONS), rasterio.open(item.assets[key].href) as src:
        return np.asarray(
            src.read(
                1,
                window=src.window(*bounds),
                out_shape=shape,
                resampling=Resampling.nearest,
                boundless=True,
                fill_value=0,
            ),
            dtype=np.uint16,
        )
