"""WebSocket endpoint — real-time, short-of-latency channel.

Client connects and sends one JSON message:
    {"subscribe": ["national", "state:MH", "district:Nagpur", "facility:MH-13-PHC-036", "user:3"]}
The manager then pushes any matching Redis-hub event back.
"""
from __future__ import annotations

import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from backend.app.websocket.manager import manager

router = APIRouter(tags=["ws"])
logger = logging.getLogger(__name__)


@router.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    topics: list[str] = []
    try:
        first = await ws.receive_text()
        try:
            msg = json.loads(first)
            topics = msg.get("subscribe", [])
        except json.JSONDecodeError:
            topics = ["national"]  # default to broadcast topic
        if not isinstance(topics, list):
            topics = [str(topics)]
        await manager.add_topics(ws, [str(t) for t in topics])
        await ws.send_text(json.dumps({"event_type": "ws.connected", "topics": topics}))

        while True:
            text = await ws.receive_text()
            # Client may subscribe to more topics mid-session.
            try:
                data = json.loads(text)
                new_topics = data.get("subscribe")
                if new_topics:
                    topics = list(set(topics) | {str(t) for t in new_topics})
                    await manager.add_topics(ws, topics)
            except json.JSONDecodeError:
                pass
    except WebSocketDisconnect:
        await manager.disconnect(ws)
        logger.info("ws client disconnected (topics=%s)", topics)