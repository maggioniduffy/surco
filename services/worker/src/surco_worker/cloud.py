"""Start the backfill job on Google Cloud Run."""

import json

import httpx

TOKEN_URL = (
    "http://metadata.google.internal/computeMetadata/v1/"
    "instance/service-accounts/default/token"
)


def start_backfill(job: str) -> bool:
    """Request one execution of the job and report whether it was accepted."""
    try:
        token = (
            httpx.get(TOKEN_URL, headers={"Metadata-Flavor": "Google"}, timeout=5)
            .raise_for_status()
            .json()["access_token"]
        )
        httpx.post(
            f"https://run.googleapis.com/v2/{job}:run",
            headers={"Authorization": f"Bearer {token}"},
            json={},
            timeout=15,
        ).raise_for_status()
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        code = (
            exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
        )
        print(
            json.dumps(
                {
                    "event": "backfill_start_failed",
                    "error": type(exc).__name__,
                    "status": code,
                }
            ),
            flush=True,
        )
        return False
    return True
