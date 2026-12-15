from dataclasses import dataclass
from datetime import date

import numpy as np

from .indices import Values


@dataclass(frozen=True)
class Observation:
    obs_date: date
    scene_ids: tuple[str, ...]
    processing_baseline: str
    n_pixels: int
    valid_fraction: float
    usable: bool
    ndvi_mean: float | None = None
    ndvi_p10: float | None = None
    ndvi_p90: float | None = None
    ndmi_mean: float | None = None
    ndmi_p10: float | None = None
    ndmi_p90: float | None = None


def distribution(
    values: Values,
) -> tuple[float, float, float] | tuple[None, None, None]:
    finite = values[np.isfinite(values)]
    if not finite.size:
        return None, None, None
    low, high = np.percentile(finite, [10, 90])
    return float(finite.mean()), float(low), float(high)


def summarize(
    day: date,
    scene: str,
    baseline: str,
    total: int,
    ndvi: Values,
    ndmi: Values,
    threshold: float = 0.70,
) -> Observation:
    count = ndvi.size
    fraction = count / total if total else 0.0
    if fraction < threshold:
        return Observation(day, (scene,), baseline, count, fraction, False)
    return Observation(
        day,
        (scene,),
        baseline,
        count,
        fraction,
        True,
        *distribution(ndvi),
        *distribution(ndmi),
    )
