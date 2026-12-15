"""Run with uv run --project services/worker --locked scripts/pipeline_v0.py."""

import argparse
import csv
import json
from dataclasses import asdict
from datetime import date
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from pyproj import Transformer
from shapely import Point, box, total_bounds, transform
from surco_worker.pipeline.dedupe import dedupe
from surco_worker.pipeline.read import observe
from surco_worker.pipeline.search import search
from surco_worker.pipeline.stats import Observation

OUT = Path(__file__).resolve().parents[1] / "data/out"
WGS84 = Transformer.from_crs(32720, 4326, always_xy=True)
FIELDS = [
    transform(p, WGS84.transform, interleaved=False)
    for p in (
        Point(410600, 6561650).buffer(650, quad_segs=4),
        box(410410, 6560140, 411310, 6560890),
    )
]


def series(interval: str, resume: bool) -> tuple[list[Observation], list[Observation]]:
    cache = OUT / "v0-scenes"
    cache.mkdir(parents=True, exist_ok=True)
    pivot, dry = [], []
    for n, item in enumerate(search(tuple(total_bounds(FIELDS)), interval), 1):
        path = cache / f"{item.id}.json"
        if resume and path.exists():
            rows = []
            for record in json.loads(path.read_text()):
                record["obs_date"] = date.fromisoformat(record["obs_date"])
                record["scene_ids"] = tuple(record["scene_ids"])
                rows.append(Observation(**record))
        else:
            rows = observe(item, FIELDS)
            temporary = path.with_suffix(".tmp")
            temporary.write_text(json.dumps([asdict(row) for row in rows], default=str))
            temporary.replace(path)
        pivot.append(rows[0])
        dry.append(rows[1])
        print(n, item.id, rows[0].ndvi_mean, rows[1].ndvi_mean, flush=True)
    return dedupe(pivot), dedupe(dry)


def write_csv(name: str, rows: list[Observation]) -> None:
    with (OUT / f"{name}_v0.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["field_id", *asdict(rows[0])])
        writer.writeheader()
        for row in rows:
            writer.writerow(
                {
                    **asdict(row),
                    "field_id": uuid5(NAMESPACE_URL, f"surco:v0:{name}"),
                    "scene_ids": "{" + ",".join(row.scene_ids) + "}",
                    "usable": str(row.usable).lower(),
                }
            )


def plot(pivot: list[Observation], dry: list[Observation]) -> None:
    fig, axes = plt.subplots(2, 1, sharex=True, figsize=(14, 7.5))
    colors = ("#006c63", "#b7591d")
    for ax, metric, title in zip(
        axes,
        ("ndvi", "ndmi"),
        ("NDVI   ·   Greenness", "NDMI   ·   Canopy moisture index"),
        strict=True,
    ):
        for i, (rows, label, color) in enumerate(
            zip((pivot, dry), ("Pivot", "Dryland"), colors, strict=True)
        ):
            valid = [
                r for r in rows if r.usable and getattr(r, f"{metric}_mean") is not None
            ]
            dates = [r.obs_date for r in valid]
            low, mean, high = (
                [getattr(r, f"{metric}_{stat}") for r in valid]
                for stat in ("p10", "mean", "p90")
            )
            ax.fill_between(dates, low, high, color=color, alpha=0.14, linewidth=0)
            ax.plot(
                dates,
                mean,
                color=color,
                label=label,
                marker=".",
                markersize=4,
                linewidth=1.35,
            )
            cloudy = [r.obs_date for r in rows if not r.usable]
            ax.scatter(
                cloudy,
                [0.075 - 0.045 * i] * len(cloudy),
                marker="|",
                s=24,
                color=color,
                transform=ax.get_xaxis_transform(),
            )
        ax.set_title(title, loc="left", fontsize=12, fontweight="bold")
        ax.spines[:].set_visible(False)
        ax.grid(axis="y", alpha=0.25)
        ax.margins(x=0.01, y=0.16)
    axes[0].legend(frameon=False, ncol=2, loc="upper right", bbox_to_anchor=(1, 1.16))
    axes[-1].xaxis.set_major_locator(mdates.MonthLocator(interval=2))
    axes[-1].xaxis.set_major_formatter(mdates.DateFormatter("%b\n%Y"))
    fig.suptitle(
        "Córdoba   /   Pivot and adjacent dryland",
        x=0.06,
        ha="left",
        fontsize=18,
        fontweight="bold",
    )
    fig.text(
        0.06,
        0.915,
        "Sentinel-2 L2A    •    Lines connect usable means    •    Shading shows p10–p90    •    Ticks mark dates with <70% valid pixels",
    )
    fig.subplots_adjust(left=0.06, right=0.98, top=0.84, bottom=0.09, hspace=0.27)
    fig.savefig(OUT / "pivot_v0.png", dpi=150)
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Write Sentinel-2 field observations and plot to data/out."
    )
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Reuse completed scenes from an interrupted run with unchanged fields and processing rules.",
    )
    args = parser.parse_args()
    before_after, _ = series("2022-01-14/2022-02-03", args.resume)
    write_csv("baseline", before_after)
    pivot, dry = series("2024-12-15/2026-12-15", args.resume)
    write_csv("pivot", pivot)
    write_csv("dryland", dry)
    plot(pivot, dry)


if __name__ == "__main__":
    main()
