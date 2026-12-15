from collections.abc import Iterable
from datetime import date

from .stats import Observation


def dedupe(rows: Iterable[Observation]) -> list[Observation]:
    def rank(row: Observation) -> tuple[int, float, tuple[str, ...]]:
        return row.n_pixels, float(row.processing_baseline), row.scene_ids

    best: dict[date, Observation] = {}
    for row in rows:
        if row.obs_date not in best or rank(row) > rank(best[row.obs_date]):
            best[row.obs_date] = row
    return [best[day] for day in sorted(best)]
