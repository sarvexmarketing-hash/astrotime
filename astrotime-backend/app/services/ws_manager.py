"""Real-time WebSocket connection manager for chat, typing indicators, receipts, and presence."""

from __future__ import annotations

import logging
from collections import defaultdict
from typing import Any

from fastapi import WebSocket

from app.db.redis import get_redis

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active WebSocket connections keyed by consultation room and user ID."""

    def __init__(self) -> None:
        self.rooms: dict[str, dict[str, set[WebSocket]]] = defaultdict(lambda: defaultdict(set))

    async def connect(self, consultation_id: str, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.rooms[consultation_id][user_id].add(websocket)
        await self.set_presence(user_id, online=True)

    async def disconnect(self, consultation_id: str, user_id: str, websocket: WebSocket) -> None:
        user_sockets = self.rooms[consultation_id].get(user_id)
        if user_sockets and websocket in user_sockets:
            user_sockets.remove(websocket)
        if user_sockets is not None and len(user_sockets) == 0:
            self.rooms[consultation_id].pop(user_id, None)
        if len(self.rooms[consultation_id]) == 0:
            self.rooms.pop(consultation_id, None)
        still_connected = any(user_id in users for users in self.rooms.values())
        if not still_connected:
            await self.set_presence(user_id, online=False)

    async def set_presence(self, user_id: str, online: bool) -> None:
        try:
            client = get_redis()
            if online:
                await client.setex(f"presence:user:{user_id}", 300, "online")
            else:
                await client.delete(f"presence:user:{user_id}")
        except Exception as exc:
            logger.debug("Redis presence update skipped: %s", exc)

    async def is_user_online(self, user_id: str) -> bool:
        if any(user_id in users for users in self.rooms.values()):
            return True
        try:
            client = get_redis()
            return (await client.get(f"presence:user:{user_id}")) == "online"
        except Exception:
            return False

    async def broadcast_room(self, consultation_id: str, payload: dict[str, Any], exclude_user: str | None = None) -> None:
        users = self.rooms.get(consultation_id, {})
        for uid, sockets in list(users.items()):
            if exclude_user and uid == exclude_user:
                continue
            for ws in list(sockets):
                try:
                    await ws.send_json(payload)
                except Exception:
                    sockets.discard(ws)


ws_manager = ConnectionManager()
