from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from statistics import mean, stdev
from typing import Literal

from .pipeline.stats import Observation

type Category = Literal["drier", "slightly_drier", "usual", "not_enough_history"]
type Colour = Literal["dry-text", "ink"]


@dataclass(frozen=True)
class Headline:
    category: Category
    headline_key: Category
    colour: Colour
    text: str


def classify(z: float | None) -> Headline:
    """Thresholds, wording and colour tokens from docs/design/copy.md, Status headline."""
    if z is None:
        return Headline(
            "not_enough_history",
            "not_enough_history",
            "ink",
            "Not enough history to compare yet",
        )
    if z <= -1:
        return Headline(
            "drier", "drier", "dry-text", "Drier than usual for this time of year"
        )
    if z <= -0.5:
        return Headline(
            "slightly_drier", "slightly_drier", "dry-text", "Slightly drier than usual"
        )
    return Headline("usual", "usual", "ink", "Within the usual range")


@dataclass(frozen=True)
class Comparison:
    z: float | None
    past_seasons: int
    sample_size: int


def season(day: date) -> int:
    return day.year - int(day.month < 7)


def same_week(day: date, observation: date) -> bool:
    # Centre the window in the historical calendar, including its leap day.
    # A selected Feb 29 uses a leap calendar even in non-leap comparison years.
    year = 2000 if (day.month, day.day) == (2, 29) else observation.year
    centre = day.replace(year=year)
    distance = abs((observation.replace(year=year) - centre).days)
    length = (date(year, 12, 31) - date(year, 1, 1)).days + 1
    return min(distance, length - distance) <= 7


def compare(day: date, ndmi_mean: float, rows: Iterable[Observation]) -> Comparison:
    current = season(day)
    samples: list[float] = []
    seasons: set[int] = set()
    for row in rows:
        past = season(row.obs_date)
        if (
            row.usable
            and row.ndmi_mean is not None
            and 1 <= current - past <= 4
            and same_week(day, row.obs_date)
        ):
            samples.append(row.ndmi_mean)
            seasons.add(past)
    z = None
    if len(seasons) >= 2 and len(samples) >= 4:
        # These observations sample the seasonal distribution, so use n-1.
        sigma = stdev(samples)
        if sigma:
            z = (ndmi_mean - mean(samples)) / sigma
    return Comparison(z, len(seasons), len(samples))
