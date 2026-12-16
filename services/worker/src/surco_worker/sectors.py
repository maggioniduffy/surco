from collections import defaultdict
from math import atan2, degrees, isclose
from statistics import fmean

from pydantic import BaseModel

# Both cutoffs are from the 2026-12-15 user decision.
MIN_DEFICIT = 0.03
MIN_SHARE = 0.10
DIRECTIONS = (
    "north",
    "north-east",
    "east",
    "south-east",
    "south",
    "south-west",
    "west",
    "north-west",
)


class Sector(BaseModel):
    label: str
    ndmi_mean: float
    field_mean: float


def direction(bearing: float) -> str:
    return DIRECTIONS[int((bearing + 22.5) % 360 // 45)]


def driest(pixels: list[tuple[float, float, float]]) -> Sector | None:
    """Clear field pixels as (east, north, NDMI) relative to the projected centroid."""
    if not pixels:
        return None
    groups: dict[str, list[float]] = defaultdict(list)
    for east, north, value in pixels:
        groups[direction(degrees(atan2(east, north)))].append(value)
    means = {label: fmean(values) for label, values in groups.items()}
    label = min(means, key=means.__getitem__)
    field_mean = fmean(value for _, _, value in pixels)
    deficit = field_mean - means[label]
    if len(groups[label]) < MIN_SHARE * len(pixels):
        return None
    if deficit < MIN_DEFICIT and not isclose(
        deficit, MIN_DEFICIT, rel_tol=0, abs_tol=1e-15
    ):
        return None
    return Sector(label=label, ndmi_mean=means[label], field_mean=field_mean)
