"""Optional mem0 integration.

The app runs without mem0 installed or configured. When MEM0 is available, the
agent can search and write user-scoped memories through this small wrapper.
"""
import logging
from functools import cached_property
from typing import Any

from ..config import get_settings

logger = logging.getLogger("thoughtverse.ai.memory")


class MemoryStore:
    @cached_property
    def _client(self) -> Any:
        settings = get_settings()
        if not settings.mem0_enabled:
            return None
        try:
            from mem0 import MemoryClient  # type: ignore
        except Exception:
            logger.info("mem0 is enabled but the mem0 package is not installed")
            return None
        try:
            return MemoryClient(api_key=settings.mem0_api_key) if settings.mem0_api_key else MemoryClient()
        except Exception:
            logger.exception("mem0 client initialization failed")
            return None

    @property
    def enabled(self) -> bool:
        return self._client is not None

    def search(self, user_id: str, query: str | None, limit: int = 8) -> list[str]:
        if not self.enabled or not query:
            return []
        try:
            results = self._client.search(query=query, user_id=user_id, limit=limit)
        except Exception:
            logger.exception("mem0 search failed")
            return []
        return [_memory_text(item) for item in _as_list(results) if _memory_text(item)]

    def add(self, user_id: str, content: str) -> None:
        if not self.enabled or not content.strip():
            return
        try:
            self._client.add(content, user_id=user_id)
        except Exception:
            logger.exception("mem0 add failed")


def _as_list(results: Any) -> list[Any]:
    if isinstance(results, list):
        return results
    if isinstance(results, dict):
        for key in ("results", "memories", "data"):
            value = results.get(key)
            if isinstance(value, list):
                return value
    return []


def _memory_text(item: Any) -> str:
    if isinstance(item, str):
        return item.strip()
    if isinstance(item, dict):
        for key in ("memory", "text", "content"):
            value = item.get(key)
            if isinstance(value, str):
                return value.strip()
    return ""


memory_store = MemoryStore()

