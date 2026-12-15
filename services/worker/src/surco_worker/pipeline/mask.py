from typing import Any

import numpy as np
from numpy.typing import NDArray
from rasterio import Affine
from rasterio.features import geometry_mask
from shapely import Polygon


def footprint(
    field: Polygon, shape: tuple[int, int], transform: Affine
) -> NDArray[np.bool_]:
    return np.asarray(
        geometry_mask([field], shape, transform, invert=True), dtype=np.bool_
    )


def valid_pixels(inside: NDArray[np.bool_], scl: NDArray[Any]) -> NDArray[np.bool_]:
    return np.logical_and(inside, np.isin(scl, [4, 5, 7]))
