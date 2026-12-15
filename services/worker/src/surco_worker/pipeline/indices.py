import numpy as np
from numpy.typing import NDArray

type Values = NDArray[np.float64]


def reflectance(dn: NDArray[np.uint16], baseline: str, applied: bool) -> Values:
    # Earth Search may retain offset=-0.1 in raster:bands after correction.
    offset = 1000 if float(baseline) >= 4 and not applied else 0
    return (dn.astype(np.float64) - offset) / 10000


def difference(a: Values, b: Values) -> Values:
    total = a + b
    result = np.full_like(total, np.nan)
    np.divide(a - b, total, out=result, where=total != 0)
    return np.clip(result, -1, 1)


def indices(red: Values, nir: Values, swir: Values) -> tuple[Values, Values]:
    return difference(nir, red), difference(nir, swir)
