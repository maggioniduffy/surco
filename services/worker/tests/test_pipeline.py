from datetime import date

import numpy as np
import pytest
from rasterio.transform import from_origin
from shapely.geometry import box

from surco_worker.pipeline.dedupe import dedupe
from surco_worker.pipeline.geometry import project, utm_epsg
from surco_worker.pipeline.indices import indices, reflectance
from surco_worker.pipeline.mask import footprint, valid_pixels
from surco_worker.pipeline.stats import Observation, summarize


def test_scl_and_polygon() -> None:
    inside = np.arange(13) < 12
    scl = np.append(np.arange(12), 4)
    assert np.flatnonzero(valid_pixels(inside, scl)).tolist() == [4, 5, 7]


@pytest.mark.parametrize(
    "day,baseline,applied,dn",
    [
        ("2022-01-22", "03.01", False, 2000),
        ("2022-01-29", "04.00", False, 3000),
        ("2025-10-23", "05.11", True, 2000),
    ],
)
def test_offset(day: str, baseline: str, applied: bool, dn: int) -> None:
    assert reflectance(np.array([dn], dtype=np.uint16), baseline, applied)[
        0
    ] == pytest.approx(0.2), day


def test_indices() -> None:
    red, nir, swir = np.array([[0.0, 1.0, -1.0], [0.0, 3.0, 2.0], [0.0, 2.0, -1.0]])
    with np.errstate(divide="raise", invalid="raise"):
        vi, mi = indices(red, nir, swir)
    np.testing.assert_allclose(vi, [np.nan, 0.5, 1], equal_nan=True)
    np.testing.assert_allclose(mi, [np.nan, 0.2, 1], equal_nan=True)


def test_buffer() -> None:
    field = box(-63.94, -31.08, -63.93, -31.07)
    assert utm_epsg(field) == 32720
    full = project(field, 32720, 0)
    grid = from_origin(full.bounds[0], full.bounds[3], 10, 10)
    assert (
        0
        < footprint(project(field, 32720), (120, 120), grid).sum()
        < footprint(full, (120, 120), grid).sum()
    )


def test_threshold() -> None:
    values = np.arange(100) / 100
    for count in (69, 70):
        row = summarize(
            date(2025, 1, 1), "a", "04.00", 100, values[:count], values[:count]
        )
        assert row.n_pixels == count
        assert row.valid_fraction == count / 100
        assert row.usable == (count == 70)
        if row.usable:
            assert row.ndvi_mean == pytest.approx(0.345)
            assert row.ndmi_p10 == pytest.approx(0.069)
            assert row.ndmi_p90 == pytest.approx(0.621)
        else:
            assert row.ndvi_mean is row.ndmi_p90 is None


def test_dedupe() -> None:
    def row(day: int, name: str, count: int, baseline: str) -> Observation:
        values = np.ones(count)
        return summarize(date(2025, 1, day), name, baseline, 100, values, values)

    best = row(1, "best", 90, "05.10")
    next_day = row(2, "next", 70, "04.00")
    assert dedupe(
        [next_day, row(1, "old", 90, "05.09"), best, row(1, "cloudy", 80, "05.11")]
    ) == [best, next_day]
