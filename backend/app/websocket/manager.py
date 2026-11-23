"""WebSocket connection manager + Redis subscriber.

Clients connect to ``/ws`` and send an initial ``{"subscribe": [topics...]}``
message (topics like ``national``, ``state:MH``, ``district:Nagpur``,
``facility:MH-13-PHC-036``, or ``user:<id>``). The manager matches inbound
Redis events against the union of each connection's topics and pushes them.

Redis is only a fan-out bus — if it is unavailable, clients stay connected
(and can use REST retries); nothing is fabricated.
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import logging
from typing import Any

from fastapi import WebSocket

from backend.app.config import settings

logger = logging.getLogger(__name__)
CHANNEL = "aushad-saathi:events"


class ConnectionManager:
    def __init__(self) -> None:
        self._conns: dict[WebSocket, set[str]] = {}
        self._sub_task: asyncio.Task | None = None

    async def connect(self, ws: WebSocket, topics: list[str]) -> None:
        await ws.accept()
        self._conns[ws] = set(topics)

    async def add_topics(self, ws: WebSocket, topics: list[str]) -> int:
        self._conns.setdefault(ws, set()).update(topics)
        return len(self._conns[ws])

    async def disconnect(self, ws: WebSocket) -> None:
        self._conns.pop(ws, None)

    async def push(self, ws: WebSocket, message: dict[str, Any]) -> bool:
        try:
            await ws.send_text(json.dumps(message))
            return True
        except Exception:  # noqa: BLE001
            self._conns.pop(ws, None)
            return False

    def _matches(self, client_topics: set[str], event_topics: list[str]) -> bool:
        return bool(client_topics & set(event_topics))

    async def broadcast_event(self, event: dict[str, Any]) -> int:
        topics = event.get("topics") or []
        payload = {"event_type": event["event_type"], "ts": event.get("ts"), "payload": event.get("payload")}
        sent = 0
        for ws, subs in list(self._conns.items()):
            if self._matches(subs, topics) or "all" in subs:
                sent += 1 if await self.push(ws, payload) else 0
        return sent

    async def start_subscriber(self) -> None:
        """Long-lived Redis pub/sub loop; restarts tolerated, never crashes app."""
        while True:
            try:
                import redis.asyncio as aioredis

                client = aioredis.from_url(
                    _async_url(),
                    decode_responses=True,
                    ssl_cert_reqs="none" if "upstash.io" in settings.redis_url else None,
                )
                pubsub = client.pubsub()
                await pubsub.subscribe(CHANNEL)
                logger.info("websocket redis subscriber started")
                async for message in pubsub.listen():
                    if message.get("type") != "message":
                        continue
                    with contextlib.suppress(json.JSONDecodeError):
                        event = json.loads(message["data"])
                        await self.broadcast_event(event)
            except asyncio.CancelledError:  # pragma: no cover
                raise
            except Exception:  # noqa: BLE001
                logger.warning("redis subscriber dropped; retrying in 5s")
                await asyncio.sleep(5)

    async def stop_subscriber(self) -> None:
        if self._sub_task:
            self._sub_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._sub_task
            self._sub_task = None

    def loop_run(self) -> asyncio.Task:
        """Spawn the subscriber as a task in the current (app) event loop."""
        self._sub_task = asyncio.create_task(self.start_subscriber())
        return self._sub_task


def _async_url() -> str:
    return settings.redis_url


manager = ConnectionManager()