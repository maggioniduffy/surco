from concurrent.futures import ThreadPoolExecutor
from datetime import UTC
from math import ceil, floor

import numpy as np
import rasterio
from numpy.typing import NDArray
from pystac import Item
from rasterio.enums import Resampling
from shapely import Polygon, total_bounds

from .geometry import project
from .indices import indices, reflectance
from .mask import footprint, valid_pixels
from .search import C1
from .stats import Observation, summarize

COG_OPTIONS = {
    "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
    "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif",
    "CPL_VSIL_CURL_USE_HEAD": "NO",
    "GDAL_HTTP_MAX_RETRY": "3",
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

    def band(key: str) -> NDArray[np.uint16]:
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

    # Only the four independent band windows of this one acquisition overlap.
    with ThreadPoolExecutor(max_workers=4) as pool:
        red, nir, swir, scl = pool.map(band, ("red", "nir", "swir16", "scl"))
    vi, mi = indices(*(reflectance(b, baseline, applied) for b in (red, nir, swir)))
    rows = []
    for field in interiors:
        inside = footprint(field, shape, grid)
        valid = valid_pixels(inside, scl)
        rows.append(
            summarize(day, item.id, baseline, int(inside.sum()), vi[valid], mi[valid])
        )
    return rows
