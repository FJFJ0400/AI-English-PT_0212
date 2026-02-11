"""
Lightweight in-memory TTL cache helpers.

This cache is process-local and best-effort. It helps reduce repeated
external API calls on warm Lambda containers.
"""

import hashlib
import json
import time
from collections import OrderedDict
from threading import Lock

from config import (
    CACHE_MAX_ITEMS,
    HINT_CACHE_TTL_SECONDS,
    SUMMARY_CACHE_TTL_SECONDS,
    TTS_CACHE_TTL_SECONDS
)


class TTLCache:
    """Simple thread-safe TTL cache with LRU eviction."""

    def __init__(self, ttl_seconds=300, max_items=200):
        self.ttl_seconds = ttl_seconds
        self.max_items = max_items
        self._items = OrderedDict()
        self._lock = Lock()

    def get(self, key):
        now = time.time()
        with self._lock:
            item = self._items.get(key)
            if not item:
                return None

            value, expires_at = item
            if expires_at <= now:
                del self._items[key]
                return None

            # LRU touch
            self._items.move_to_end(key)
            return value

    def set(self, key, value, ttl_seconds=None):
        expires_at = time.time() + (ttl_seconds or self.ttl_seconds)
        with self._lock:
            self._items[key] = (value, expires_at)
            self._items.move_to_end(key)
            self._prune_locked()

    def _prune_locked(self):
        # Remove expired first
        now = time.time()
        expired_keys = [k for k, (_, exp) in self._items.items() if exp <= now]
        for key in expired_keys:
            del self._items[key]

        # Then cap by max size (LRU)
        while len(self._items) > self.max_items:
            self._items.popitem(last=False)


def make_cache_key(namespace, payload):
    """Builds deterministic cache key from a namespaced payload object."""
    digest = hashlib.sha256(
        json.dumps(payload, sort_keys=True, ensure_ascii=False).encode('utf-8')
    ).hexdigest()
    return f"{namespace}:{digest}"


_tts_cache = TTLCache(ttl_seconds=TTS_CACHE_TTL_SECONDS, max_items=CACHE_MAX_ITEMS)
_hint_cache = TTLCache(ttl_seconds=HINT_CACHE_TTL_SECONDS, max_items=CACHE_MAX_ITEMS)
_summary_cache = TTLCache(ttl_seconds=SUMMARY_CACHE_TTL_SECONDS, max_items=CACHE_MAX_ITEMS)


def get_tts_cache():
    return _tts_cache


def get_hint_cache():
    return _hint_cache


def get_summary_cache():
    return _summary_cache
