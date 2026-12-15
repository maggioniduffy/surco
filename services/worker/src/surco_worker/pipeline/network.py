from collections.abc import Callable
from time import sleep

import httpx
from pystac_client.exceptions import APIError
from rasterio.errors import RasterioIOError


class ProviderError(Exception):
    """A safe error message for the public field status."""


def retry[T](provider: str, call: Callable[[], T], backoff: float = 1.0) -> T:
    for attempt in range(1, 4):
        try:
            return call()
        except (APIError, httpx.HTTPError, RasterioIOError) as exc:
            status = (
                exc.response.status_code
                if isinstance(exc, httpx.HTTPStatusError)
                else getattr(exc, "status_code", None)
            )
            permanent = (
                status is not None and 400 <= status < 500 and status not in (408, 429)
            )
            if permanent or attempt == 3:
                detail = (
                    "timeout"
                    if isinstance(exc, httpx.TimeoutException)
                    or "timed out" in str(exc).lower()
                    else f"HTTP {status}"
                    if status
                    else "connection or read failure"
                )
                raise ProviderError(
                    f"{provider} {detail} after {attempt} attempt(s). Retry backfill."
                ) from exc
            sleep(backoff * 2 ** (attempt - 1))
    raise AssertionError("Retry loop exhausted")
