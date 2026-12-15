from collections.abc import Iterator
from datetime import date, datetime

from pystac import Item
from pystac_client import Client

ENDPOINT = "https://earth-search.aws.element84.com/v1"
C1 = "sentinel-2-c1-l2a"


def acquisition(item: Item) -> tuple[datetime | None, str]:
    return item.datetime, item.properties["grid:code"]


def search(
    bounds: tuple[float, float, float, float],
    interval: str,
    max_cloud: float | None = None,
) -> Iterator[Item]:
    client = Client.open(ENDPOINT)
    query = {"eo:cloud_cover": {"lt": max_cloud}} if max_cloud is not None else None
    alternatives: dict[tuple[datetime | None, str], Item] = {}
    for item in client.search(
        collections=["sentinel-2-l2a"],
        bbox=bounds,
        datetime=interval,
        query=query,
        limit=50,
    ).items():
        # A subset of the early 2025 legacy COGs have contradictory BOA
        # metadata. Use the exact same acquisition from Collection 1.
        if (
            item.datetime is not None
            and date(2025, 1, 21) <= item.datetime.date() <= date(2025, 3, 9)
            and not item.properties["earthsearch:boa_offset_applied"]
        ):
            if not alternatives:
                alternatives = {
                    acquisition(other): other
                    for other in client.search(
                        collections=[C1],
                        bbox=bounds,
                        datetime="2025-01-21/2025-03-09",
                        limit=50,
                    ).items()
                }
            yield alternatives[acquisition(item)]
        else:
            yield item
