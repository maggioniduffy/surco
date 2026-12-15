from collections.abc import Iterator
from typing import Any

from pystac import Item
from pystac_client import Client
from pystac_client.stac_api_io import StacApiIO

from .network import retry

TIMEOUT = (10.0, 35.0)
BACKOFF = 1.0


class SearchIO(StacApiIO):
    def request(
        self,
        href: str,
        method: str | None = None,
        headers: dict[str, str] | None = None,
        parameters: dict[str, Any] | None = None,
    ) -> str:
        request = super().request
        return retry(
            "STAC", lambda: request(href, method, headers, parameters), BACKOFF
        )


ENDPOINT = "https://earth-search.aws.element84.com/v1"
C1 = "sentinel-2-c1-l2a"


def search(
    bounds: tuple[float, float, float, float],
    interval: str,
    max_cloud: float | None = None,
) -> Iterator[Item]:
    io = SearchIO(max_retries=None)
    with io.session:
        client = Client.open(ENDPOINT, stac_io=io, timeout=TIMEOUT)
        query = {"eo:cloud_cover": {"lt": max_cloud}} if max_cloud is not None else None
        # Fetch the metadata pages together so the connection does not sit
        # idle while a page of raster windows is processed.
        items = list(
            client.search(
                collections=[C1], bbox=bounds, datetime=interval, query=query, limit=50
            ).items()
        )
    yield from items
