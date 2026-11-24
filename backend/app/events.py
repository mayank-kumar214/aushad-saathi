"""Event publishing - the single entry point for real-time notifications.

Every state-changing domain action calls ``publish_event`` with a typed event
name and a list of target topics. The payload is JSON-serialized onto the
configured Redis channel (Upstash/hosted) and the WebSocket manager delivers
it to connected clients whose subscription set intersects the topics.
"""
from __future__ import annotations

import json
import logging
import time
from typing import Any

from backend.app.integrations.redis import redis_client

_channel = "aushad-saathi:events"
logger = logging.getLogger(__name__)


def publish_event(event_type: str, *, topics: list[str], payload: dict[str, Any]) -> None:
    """Best-effort publish. Redis is volatile - a failure only costs live updates."""
    body = {
        "event_type": event_type,
        "topics": topics,
        "payload": payload,
        "ts": int(time.time()),
    }
    try:
        redis_client().publish(_channel, json.dumps(body))
    except Exception:  # noqa: BLE001 - never let the event bus break the request
        logger.warning("redis publish failed (live updates degraded): %s", event_type)