"""Redis client factory for hosted (Upstash) or local Redis.

Upstash serves Redis over TLS (``rediss://``) on port 6379 straight into
redis-py 5.x. Its managed CA chain is not always verifiable by default
clients, so we disable certificate verification only for Upstash endpoints
(LAN traffic is TLS-encrypted regardless; the token is the credential).

Redis is never the source of truth — it only carries pub/sub fan-out for the
WebSocket bus and ephemeral caches. If it is down, in-app features degrade to
no-live-updates, never to wrong data.
"""
from __future__ import annotations

import redis as redis_lib
from redis import Redis

from backend.app.config import settings


def redis_client(*, decode_responses: bool = True, **kwargs) -> Redis:
    url = settings.redis_url
    opts: dict = {"decode_responses": decode_responses}
    if "upstash.io" in url and url.startswith("rediss://"):
        # Upstash: skip CA verification for the managed TLS endpoint.
        opts["ssl_cert_reqs"] = "none"
    opts.update(kwargs)
    return redis_lib.from_url(url, **opts)


def redis_ping_ok() -> bool:
    """Best-effort liveness probe; never raise (health endpoint reports degraded)."""
    try:
        return bool(redis_client().ping())
    except Exception:
        return False